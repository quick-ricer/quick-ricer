import { Camera, Minus, Plus, RotateCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { command, exportImage } from './actions'
import { Engine, type Config, type EngineEvent, type Files } from './engine'
import { editors } from './editor'
import { bytesOf, useWallpaper, WallpaperButton } from './Wallpapers'
import { addWallpaper, fail, get, nextId, open, set, setHardware, setPrefs, shownTheme, useStore } from './store'
import { variables } from './themes'
import { Seg } from './ui'

const SCREENS = { '1280x720': '1280 × 720', '1920x1080': '1920 × 1080', '2560x1080': '2560 × 1080', '1080x1920': '1080 × 1920' }
const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3]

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
  const fit = shell ? Math.min(1, (box.w - 40) / sw, (box.h - 88) / sh) : size.w ? Math.max(0.25, Math.min(1.5, (box.w - 48) / size.w, (box.h - 120) / size.h)) : 1
  const zoom = Math.max(0.05, zoomPref === 'fit' ? fit : zoomPref)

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

  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }))
    watch.observe(area.current!)
    return () => watch.disconnect()
  }, [])

  const first = useRef(true)
  useEffect(() => {
    if (!box.w) return
    const t = setTimeout(() => render(), first.current ? 0 : 90)
    first.current = false
    return () => clearTimeout(t)
  }, [project.files, entry, shell, box.w > 0])
  useEffect(() => { if (percent === 100) engine.current?.setConfig(config) }, [config, percent === 100])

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

  const step = (dir: 1 | -1) => set({ zoom: (dir > 0 ? STEPS.find((s) => s > zoom + 0.01) : [...STEPS].reverse().find((s) => s < zoom - 0.01)) ?? zoom })
  const name = project.name

  return (
    <div className="pane grow" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }}
      onDrop={(e) => { setOver(false); const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/')); if (file) { e.preventDefault(); addWallpaper(file).catch(fail) } }}>
      <div className="bar">
        <Seg label="What to preview" value={shell ? 'shell' : 'file'} onChange={(v) => setPrefs({ scope: v })} options={hasShell ? [['shell', 'Shell'], ['file', 'Widget']] : [['file', 'Widget']]} />
        {shell ? (
          <select className="pick" aria-label="Screen size" value={screen} onChange={(e) => setPrefs({ screen: e.target.value })}>{Object.entries(SCREENS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        ) : <span className="cut" title={entry} style={{ paddingLeft: 4 }}>{entry.replace(/^.*\//, '')}{size.w ? <span className="mut">{`  ${size.w} × ${size.h}`}</span> : ''}</span>}
        <span className="grow" />
        <span className="wallset">Wallpaper<WallpaperButton /></span>
      </div>
      <div className={shell ? 'desk' : 'desk full'}>
        <div ref={area} className={`stage ${shell ? '' : 'fill'}`}>
          <div ref={frame} className="frame" style={shell ? { width: Math.round(sw * zoom), height: Math.round(sh * zoom) } : undefined} />
        </div>
        {percent < 100 && !broken && entry && <div className="cover" role="status"><span>Starting the preview</span><div className="track"><i style={{ width: `${percent}%` }} /></div></div>}
        {broken && <div className="cover" role="alert"><b style={{ color: 'var(--ink)' }}>The preview couldn’t start</b><span style={{ maxWidth: 360, textAlign: 'center' }}>{broken}</span><button className="btn" onClick={() => location.reload()}>Reload the page</button></div>}
        {!entry && <div className="cover">Add a QML file to preview it.</div>}
        {status === 'error' && percent === 100 && <ErrorNote stale={stale} />}
        {over && <div className="dropzone">Use as wallpaper</div>}
        {entry && percent === 100 && !broken && <div className="float bc">
          <button className="sq" title="Zoom out" aria-label="Zoom out" onClick={() => step(-1)}><Minus size={15} /></button>
          <button className="pick zoom" title="Zoom to fit" onClick={() => set({ zoom: 'fit' })}>{Math.round(zoom * 100)}%</button>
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
    <button style={{ position: 'absolute', left: 10, right: 10, top: 10, zIndex: 3, background: 'var(--raise)', borderRadius: 8, boxShadow: 'var(--shadow)', padding: '8px 11px', display: 'grid', gap: 1 }}
      onClick={() => { if (get().project!.active !== p.path) open(p.path, p.line, p.column); else { if (get().prefs.view === 'preview') setPrefs({ view: 'split' }); setTimeout(() => editors.goto(p.line, p.column), 30) } }}>
      <span style={{ color: 'var(--err)' }}>{p.message}</span>
      <span className="mut">{p.path}:{p.line}{stale ? ' · last working version shown' : ''}</span>
    </button>
  )
}
