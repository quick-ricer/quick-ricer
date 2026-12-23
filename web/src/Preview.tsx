import { Camera, Minus, Plus, RotateCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { command, exportImage } from './actions'
import { Engine, type Config, type EngineEvent, type Files } from './engine'
import { editors } from './editor'
import { bytesOf, useWallpaper, WallpaperButton } from './Wallpapers'
import { addWallpaper, fail, get, nextId, open, set, setHardware, setPrefs, shownTheme, useStore } from './store'
import { variables } from './themes'
import { Fading } from './motion'
import { Select } from './Select'
import { Seg } from './ui'
import { LEAST, MOST, STEPS, ZoomMenu } from './Zoom'

/** The outline of a screen, so the shapes can be told apart at a glance. */
const Shape = ({ w, h }: { w: number; h: number }) => {
  const k = 15 / Math.max(w, h)
  return <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><rect x={9 - (w * k) / 2} y={9 - (h * k) / 2} width={w * k} height={h * k} rx="1.75" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
}
const SCREENS = [[1280, 720], [1920, 1080], [2560, 1080], [1080, 1920]].map(([w, h]) => ({ value: `${w}x${h}`, label: `${w} × ${h}`, icon: <Shape w={w} h={h} /> }))

const canPreview = (path: string, files: Files) => /\.qml$/.test(path) && !/^\s*pragma\s+Singleton/m.test(String(files[path])) && path !== 'shell.qml'

export function Preview() {
  const colors = variables(useStore(shownTheme))
  const project = useStore((s) => s.project)!
  const { scope, screen, wallpaper, behindWidgets } = useStore((s) => s.prefs)
  const wall = useWallpaper()
  const [picture, setPicture] = useState('')
  const [over, setOver] = useState(false)
  const hardware = useStore((s) => s.hardware)
  const zoomPref = useStore((s) => s.zoom)
  const status = useStore((s) => s.status)
  const area = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const engine = useRef<Engine | null>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [percent, setPercent] = useState(0)
  const [broken, setBroken] = useState('')
  const [shot, setShot] = useState(0)
  const [stale, setStale] = useState(false)
  const [focus, setFocus] = useState(false)

  const hasShell = 'shell.qml' in project.files
  const lastFile = useRef('')
  if (canPreview(project.active, project.files)) lastFile.current = project.active
  if (!(lastFile.current in project.files)) lastFile.current = Object.keys(project.files).find((p) => canPreview(p, project.files)) ?? ''
  const shell = scope === 'shell' && hasShell
  const entry = shell ? 'shell.qml' : lastFile.current || (hasShell ? 'shell.qml' : '')

  const [sw, sh] = screen.split('x').map(Number)
  // Room for the frame, its shadow and the toolbar below it.
  const across = (b: typeof box) => (shell ? (b.w - 40) / sw : (b.w - 48) / size.w), down = (b: typeof box) => (shell ? (b.h - 40) / sh : (b.h - 120) / size.h)
  // Graphics cards refuse pictures much larger than this.
  const most = shell ? Math.min(MOST, 8000 / Math.max(sw, sh) / devicePixelRatio) : MOST
  const scaleFor = (b: typeof box) => {
    const n = typeof zoomPref === 'number' ? zoomPref : !shell && !size.w ? 1 : zoomPref === 'width' ? across(b) : zoomPref === 'height' ? down(b)
      : shell ? Math.min(1, across(b), down(b)) : Math.max(0.25, Math.min(1.5, across(b), down(b)))
    return Math.max(LEAST, Math.min(most, n))
  }
  const zoom = scaleFor(box)

  // A dark widget would vanish on the dark canvas, so widgets get the library's tile color.
  const canvas = colors[shell ? '--canvas' : '--tile']
  const config: Config = useMemo(() => ({ ...hardware, scope: shell ? 'shell' : 'file', entry, zoom, screenWidth: sw, screenHeight: sh, backdrop: canvas, wallpaper, picture: shell || behindWidgets ? picture : '', shot, focus }), [hardware, shell, entry, zoom, sw, sh, wallpaper, picture, behindWidgets, canvas, shot, focus])
  const latest = useRef(config)
  latest.current = config
  const run = useRef({ files: project.files, entry, quiet: false, good: null as { files: Files; entry: string } | null, problems: [] as ReturnType<typeof get>['problems'] })

  const render = (quiet = false) => {
    const r = run.current
    r.quiet = quiet
    if (!quiet) { r.files = get().project!.files; r.entry = latest.current.entry as string; r.problems = [] }
    if (!r.entry) return
    engine.current?.render(quiet ? r.good!.files : r.files, latest.current).catch((e) => { setBroken(e instanceof Error ? e.message : String(e)) })
  }

  const onEvent = (e: EngineEvent) => {
    const r = run.current
    if (e.kind === 'progress') setPercent(e.percent)
    else if (e.kind === 'loaded') {
      setPercent(100)
      setSize({ w: e.width, h: e.height })
      if (!r.quiet) {
        r.good = { files: r.files, entry: r.entry }
        setStale(false)
        // Warnings arrive after loading, so give them a moment before clearing old ones.
        setTimeout(() => { if (run.current === r && !r.quiet) set({ problems: r.problems, status: r.problems.length ? 'error' : 'running' }) }, 120)
      }
    } else if (e.kind === 'failed') {
      setPercent(100)
      if (r.quiet) return
      setTimeout(() => {
        set({ problems: r.problems, status: 'error' })
        if (r.good && r.good.entry === r.entry) { setStale(true); render(true) }
      }, 60)
    } else if (r.quiet && (e.kind === 'problem' || e.kind === 'console')) return
    else if (e.kind === 'problem') {
      if (r.problems.some((p) => p.path === e.path && p.line === e.line && p.message === e.message)) return
      r.problems = [...r.problems, { path: e.path, line: e.line, column: e.column, message: e.message }]
      if (get().status !== 'loading') set({ problems: r.problems, status: 'error' })
    } else if (e.kind === 'console') set({ output: [...get().output.slice(-199), { id: nextId(), text: e.message }] })
    else if (e.kind === 'command') {
      const list = get().activity
      const last = list[list.length - 1]
      set({ activity: last?.command === e.command ? [...list.slice(0, -1), { ...last, count: last.count + 1 }] : [...list.slice(-199), { id: nextId(), command: e.command, count: 1 }] })
    } else if (e.kind === 'set') setHardware({ [e.key]: e.value })
    else if (e.kind === 'touched') setFocus(true)
    else if (e.kind === 'shot') window.dispatchEvent(new CustomEvent('shot', { detail: e.png }))
  }
  const handler = useRef(onEvent)
  handler.current = onEvent

  useEffect(() => {
    const e = (engine.current = new Engine(frame.current!, (ev) => handler.current(ev)))
    return () => { engine.current = null; e.destroy(); set({ status: 'loading', problems: [] }) }
  }, [])

  useEffect(() => {
    let old = false
    bytesOf(wall).then((data) => engine.current?.setPicture(data)).then((name) => { if (!old && name !== undefined) setPicture(name) }).catch(fail)
    return () => { old = true }
  }, [wall?.url])

  // Drawing the QML at every step of a moving panel would drop frames. Meanwhile the last picture is
  // stretched to fit, and it is drawn once at the end.
  const hold = useRef((_: typeof box) => {})
  hold.current = (now) => {
    const f = frame.current!
    area.current!.classList.add('held')
    if (shell) f.style.scale = String(scaleFor(now) / zoom)
    else if (box.w) { f.style.width = `${box.w}px`; f.style.height = `${box.h}px`; f.style.translate = `${(now.w - box.w) / 2}px ${(now.h - box.h) / 2}px` }
  }
  useEffect(() => {
    const el = area.current!
    const watch = new ResizeObserver(() => {
      // Counts the space under scrollbars too. Otherwise one that comes and goes would change the zoom it depends on.
      const now = { w: el.offsetWidth, h: el.offsetHeight - (el.classList.contains('fill') ? 0 : 48) }
      if (document.querySelector('.gliding')) return hold.current(now)
      if (el.classList.contains('held')) {
        el.classList.remove('held')
        const f = frame.current!.style
        f.scale = f.translate = ''
        if (el.classList.contains('fill')) f.width = f.height = ''
      }
      setBox(now)
    })
    const again = () => { watch.unobserve(el); watch.observe(el) }
    watch.observe(el)
    addEventListener('glided', again)
    return () => { watch.disconnect(); removeEventListener('glided', again) }
  }, [])

  const first = useRef(true)
  useEffect(() => {
    if (!box.w) return
    const t = setTimeout(() => render(), first.current ? 0 : 90)
    first.current = false
    return () => clearTimeout(t)
  }, [project.files, entry, shell, box.w > 0])
  useEffect(() => { if (percent === 100) engine.current?.setConfig(config) }, [config, percent === 100])
  // The library covers the preview. A dialog over it may be about to take a picture.
  const covered = useStore((s) => s.library !== null && s.dialog === null)
  useEffect(() => { engine.current?.pause(covered && percent === 100) }, [covered, percent === 100])

  useEffect(() => {
    const reload = () => { run.current.good = null; render() }
    const take = () => setShot((n) => n + 1)
    const back = (e: Event) => { if (!frame.current?.contains(e.target as Node)) setFocus(false) }
    addEventListener('reload-preview', reload)
    addEventListener('focusin', back)
    addEventListener('pointerdown', back)
    addEventListener('take-shot', take)
    return () => { removeEventListener('focusin', back); removeEventListener('pointerdown', back); removeEventListener('reload-preview', reload); removeEventListener('take-shot', take) }
  }, [])

  const step = (dir: number) => { const to = dir > 0 ? STEPS.find((s) => s > zoom + 0.01) : STEPS.findLast((s) => s < zoom - 0.01); if (to) set({ zoom: Math.min(most, to) }) }
  const stepNow = useRef(step)
  stepNow.current = step
  const nudge = useRef((_: number) => {})
  nudge.current = (by) => set({ zoom: Math.max(LEAST, Math.min(most, zoom * by)) })
  useEffect(() => {
    const by = (e: Event) => stepNow.current((e as CustomEvent<number>).detail)
    // Pinching on a trackpad arrives as a wheel with Ctrl held.
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); nudge.current(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 240)) } }
    const el = area.current!
    addEventListener('zoom-by', by)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => { removeEventListener('zoom-by', by); el.removeEventListener('wheel', wheel) }
  }, [])
  const name = project.name

  return (
    <div className="pane grow" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }}
      onDrop={(e) => { setOver(false); const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/')); if (file) { e.preventDefault(); addWallpaper(file).catch(fail) } }}>
      <div className="bar">
        <Seg label="What to preview" value={shell ? 'shell' : 'file'} onChange={(v) => setPrefs({ scope: v })} options={hasShell ? [['shell', 'Shell'], ['file', 'Widget']] : [['file', 'Widget']]} />
        {shell ? (
          <Select label="Screen size" value={screen} options={SCREENS} onChange={(v) => setPrefs({ screen: v })} />
        ) : <span className="cut" title={entry} style={{ paddingLeft: 4 }}>{entry.replace(/^.*\//, '')}{size.w ? <span className="mut">{`  ${size.w} × ${size.h}`}</span> : ''}</span>}
        <span className="grow" />
        <span className="wallset">Wallpaper<WallpaperButton /></span>
      </div>
      <div className={shell ? 'desk' : 'desk full'} style={shell ? undefined : { background: canvas }}>
        <div ref={area} className={`stage ${shell ? '' : 'fill'}`}>
          <div ref={frame} className="frame" style={shell ? { width: Math.round(sw * zoom), height: Math.round(sh * zoom) } : undefined} />
        </div>
        {percent < 100 && !broken && entry && <Fading className="cover" role="status"><span>Starting the preview</span><div className="track"><i style={{ width: `${percent}%` }} /></div></Fading>}
        {broken && <div className="cover" role="alert"><b style={{ color: 'var(--ink)' }}>The preview couldn’t start</b><span style={{ maxWidth: 360, textAlign: 'center' }}>{broken}</span><button className="btn" onClick={() => location.reload()}>Reload the page</button></div>}
        {!entry && <div className="cover">Add a QML file to preview it.</div>}
        {status === 'error' && percent === 100 && <ErrorNote stale={stale} />}
        {over && <div className="dropzone">Use as wallpaper</div>}
        {entry && percent === 100 && !broken && <div className="float bc">
          <button className="sq" title="Zoom out" aria-label="Zoom out" onClick={() => step(-1)}><Minus size={15} /></button>
          <ZoomMenu zoom={zoom} pref={zoomPref} />
          <button className="sq" title="Zoom in" aria-label="Zoom in" onClick={() => step(1)}><Plus size={15} /></button>
          <i />
          <button className="sq" title="Export a picture" aria-label="Export a picture" disabled={status === 'loading'} onClick={() => exportImage(shell ? name : entry.replace(/^.*\/|\.qml$/g, '')).catch(fail)}><Camera size={15} /></button>
          <button className="sq" title="Reload" aria-label="Reload" onClick={command('reload').run}><RotateCw size={14} /></button>
        </div>}
      </div>
    </div>
  )
}

function ErrorNote({ stale }: { stale: boolean }) {
  const p = useStore((s) => s.problems.find((x) => !/^Type \w+ unavailable/.test(x.message)) ?? s.problems[0])
  if (!p) return null
  return (
    <button className="appear" style={{ position: 'absolute', left: 10, right: 10, top: 10, zIndex: 3, background: 'var(--raise)', borderRadius: 8, boxShadow: 'var(--shadow)', padding: '8px 11px', display: 'grid', gap: 1 }}
      onClick={() => { if (get().project!.active !== p.path) open(p.path, p.line, p.column); else { if (get().prefs.view === 'preview') setPrefs({ view: 'split' }); setTimeout(() => editors.goto(p.line, p.column), 30) } }}>
      <span style={{ color: 'var(--err)' }}>{p.message}</span>
      <span className="mut">{p.path}:{p.line}{stale ? ' · last working version shown' : ''}</span>
    </button>
  )
}
