import { ArrowLeft, Check, ChevronLeft, ChevronRight, Copy, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Engine, type Config } from './engine'
import { Fading, Pill, turn, turnCard } from './motion'
import { PALETTES, projectColors } from './palettes'
import { addWidget, fail, get, HARDWARE, LIBRARY, paint, set, toast, useStore, type Hardware, type Palette, type Widget } from './store'
import { bytesOf, useWallpaper, WallpaperButton } from './Wallpapers'

const KINDS: [string, string][] = [['bar', 'Bar'], ['panel', 'Panels'], ['desktop', 'Desktop'], ['overlay', 'Overlays']]

/** Library pictures are rendered at double size. */
const Shot = ({ widget }: { widget: Widget }) => <img className="shot" src={widget.image} alt="" loading="lazy" onLoad={(e) => { e.currentTarget.style.width = `${e.currentTarget.naturalWidth / 2}px` }} />

function Card({ widget }: { widget: Widget }) {
  return (
    <div className="card">
      <button onClick={() => turnCard(widget.id, () => set({ library: widget.id }))}>
        <span data-widget={widget.id} className={`pic is-${widget.kind}`} style={{ ['--tint' as string]: widget.palette[2] }}><Shot widget={widget} /></span>
        <span className="cap"><b>{widget.name}</b><span className="mut cut">{widget.description}</span></span>
      </button>
      <button className="add" title="Add to project" aria-label={`Add ${widget.name}`} onClick={() => addWidget(widget)}><Plus size={15} /></button>
    </div>
  )
}

/** Search, filters and cards, grouped by where a widget goes. */
export function Gallery({ autoFocus = false }: { autoFocus?: boolean }) {
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('')
  const words = q.trim().toLowerCase()
  const list = LIBRARY.filter((w) => (!kind || w.kind === kind) && [w.name, w.description, w.kind, ...w.tags].join(' ').toLowerCase().includes(words))
  return (
    <div className="gallery">
      <div className="tools">
        <input className="field" type="search" autoFocus={autoFocus} placeholder={`Search ${LIBRARY.length} widgets`} aria-label="Search widgets" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="kinds" role="group" aria-label="Kind">{[['', 'All'], ...KINDS].map(([k, text]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{text}</button>)}<Pill at={kind} /></div>
      </div>
      {KINDS.map(([k, text]) => {
        const some = list.filter((w) => w.kind === k)
        return some.length > 0 && <section key={k} className="appear"><h3>{text}</h3><div className="lib">{some.map((w) => <Card key={w.id} widget={w} />)}</div></section>
      })}
      {!list.length && <p className="mut">No widgets match.</p>}
    </div>
  )
}

/** Situations worth trying, by the modules a widget uses. */
const TRY: [string, string, Partial<Hardware>][] = [
  ['UPower', 'Low battery', { battery: 7, charging: false }], ['UPower', 'Charging', { battery: 46, charging: true }],
  ['Mpris', 'Paused', { playing: false }], ['Mpris', 'Long title', { title: 'A very long track title that keeps going well past the edge', artist: 'An artist with an equally long name' }],
  ['Pipewire', 'Muted', { muted: true }], ['Networking', 'Offline', { wifi: false }], ['Hyprland', 'Workspace 4', { workspace: 4 }], ['Io', 'Under load', { cpu: 92, memory: 88 }],
]

/** The widget itself, running. Its picture stands in until Qt has started. */
function Live({ widget, palette, hardware, onHardware }: { widget: Widget; palette: Palette; hardware: Hardware; onHardware: (c: Partial<Hardware>) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const engine = useRef<Engine | null>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [picture, setPicture] = useState('')
  const [shown, setShown] = useState('')
  const [focus, setFocus] = useState(false)
  const wall = useWallpaper()
  const color = useStore((s) => s.prefs.wallpaper)
  const zoom = size.w ? Math.max(0.3, Math.min(size.h < 60 ? 2 : 1.6, (box.w - 80) / size.w, (box.h - 80) / size.h)) : 1
  const config: Config = { ...hardware, scope: 'file', entry: widget.entry, zoom, backdrop: color, picture, focus }
  const latest = useRef(config)
  latest.current = config
  const change = useRef(onHardware)
  change.current = onHardware

  useEffect(() => {
    const e = (engine.current = new Engine(host.current!, (ev) => {
      if (ev.kind === 'loaded') { setSize({ w: ev.width, h: ev.height }); setTimeout(() => setShown(latest.current.entry as string), 60) }
      else if (ev.kind === 'set') change.current({ [ev.key]: ev.value })
      else if (ev.kind === 'touched') setFocus(true)
      else if (ev.kind === 'command') toast(`Blocked: ${ev.command}`)
    }))
    const watch = new ResizeObserver(([r]) => setBox({ w: r.contentRect.width, h: r.contentRect.height }))
    watch.observe(host.current!)
    return () => { watch.disconnect(); engine.current = null; e.destroy() }
  }, [])
  useEffect(() => {
    let old = false
    bytesOf(wall).then((data) => engine.current?.setPicture(data)).then((name) => { if (!old && name !== undefined) setPicture(name) }).catch(fail)
    return () => { old = true }
  }, [wall?.url])
  useEffect(() => { engine.current?.render({ [widget.entry]: paint(widget.code, palette) }, latest.current).catch(fail) }, [widget, palette])
  useEffect(() => { engine.current?.setConfig(config) }, [JSON.stringify(config)])
  return (
    <>
      <div ref={host} className="live" />
      {shown !== widget.entry && <Fading className="cover" style={wall ? { background: `center / cover url("${wall.url}")` } : { background: color }}><Shot widget={widget} /></Fading>}
    </>
  )
}

function Details({ widget }: { widget: Widget }) {
  const files = useStore((s) => s.project?.files)
  const own = useMemo(() => projectColors(files ?? {}), [files])
  const choices = useMemo(() => [['Original', widget.palette], ...(own ? [['This project', own]] : []), ...PALETTES] as [string, Palette][], [widget, own])
  const [palette, setPalette] = useState<Palette>(widget.palette)
  const [hardware, setHardware] = useState<Hardware>(HARDWARE)
  useEffect(() => { setPalette(widget.palette); setHardware(HARDWARE) }, [widget])
  const uses = widget.modules.map((m) => m.replace(/^Quickshell\.?(Services\.)?/, '') || 'Quickshell')
  const tries = TRY.filter(([m]) => uses.includes(m))
  const at = LIBRARY.indexOf(widget)
  const go = (step: number) => set({ library: LIBRARY[(at + step + LIBRARY.length) % LIBRARY.length].id })
  const same = (p: Palette) => p.join().toLowerCase() === palette.join().toLowerCase()
  return (
    <div className="details">
      <div className="stage2">
        <Live widget={widget} palette={palette} hardware={hardware} onHardware={(c) => setHardware((h) => ({ ...h, ...c }))} />
        <div className="float tl"><button onClick={() => turnCard(widget.id, () => set({ library: '' }))}><ArrowLeft size={15} />Library</button></div>
        <div className="float bc"><button className="sq" title="Previous widget" aria-label="Previous widget" onClick={() => go(-1)}><ChevronLeft size={16} /></button><WallpaperButton up /><button className="sq" title="Next widget" aria-label="Next widget" onClick={() => go(1)}><ChevronRight size={16} /></button></div>
      </div>
      <aside>
        <div key={widget.id} className="scroll appear">
          <header><h2>{widget.name}</h2><p>{widget.description}</p></header>
          <section>
            <h3>Colors</h3>
            <div className="swatches">{choices.map(([name, p]) => <button key={name} title={name} aria-label={`${name} colors`} aria-pressed={same(p)} style={{ background: `linear-gradient(135deg, ${p[0]} 62%, ${p[2]} 62%)`, color: p[1] }} onClick={() => setPalette(p)}>{same(p) && <Check size={13} strokeWidth={3} />}</button>)}</div>
            <div className="three">{(['Ground', 'Ink', 'Accent'] as const).map((name, n) => <label key={name}><input type="color" aria-label={name} value={palette[n]} onChange={(e) => setPalette(palette.map((c, k) => (k === n ? e.target.value : c)) as Palette)} />{name}</label>)}</div>
          </section>
          {(tries.length > 0 || uses.includes('Notifications')) && <section>
            <h3>Try</h3>
            <div className="chips">
              {tries.map(([, name, value]) => { const on = Object.entries(value).every(([k, v]) => hardware[k as keyof Hardware] === v); return <button key={name} className={`btn ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setHardware({ ...HARDWARE, ...(on ? {} : value) })}>{name}</button> })}
              {uses.includes('Notifications') && <button className="btn" onClick={() => setHardware((h) => ({ ...h, sent: h.sent + 1 }))}>Send one</button>}
            </div>
          </section>}
          <section>
            <dl>
              {uses.length > 0 && <><dt>Uses</dt><dd>{uses.join(', ')}</dd></>}
              <dt>Works on</dt><dd>{widget.compositors.map((c) => (c === 'any' ? 'Any compositor' : c[0].toUpperCase() + c.slice(1))).join(', ')}</dd>
              {widget.commands.length > 0 && <><dt>Runs</dt><dd className="mono">{widget.commands.map((c) => <div key={c}>{c}</div>)}</dd></>}
              <dt>Made by</dt><dd>{widget.author}</dd>
              <dt>License</dt><dd>{widget.license}</dd>
            </dl>
          </section>
        </div>
        <footer>
          <button className="btn go" onClick={() => addWidget(widget, palette)}><Plus size={15} />Add to project</button>
          <button className="btn" title="Copy the code" aria-label="Copy the code" onClick={() => navigator.clipboard.writeText(paint(widget.code, palette)).then(() => toast('Copied the code'), fail)}><Copy size={14} /></button>
        </footer>
      </aside>
    </div>
  )
}

export function LibraryPage() {
  const id = useStore((s) => s.library)
  const inProject = useStore((s) => s.project !== null)
  const widget = LIBRARY.find((w) => w.id === id)
  useEffect(() => {
    if (id === null) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || get().dialog || (e.target as HTMLElement).closest?.('.pop')) return
      const now = get().library
      if (now) turnCard(now, () => set({ library: '' }))
      else turn(() => set({ library: null }))
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [id === null])
  if (id === null) return null
  return (
    <div className="libpage" role="region" aria-label="Library" style={{ left: inProject ? 44 : 0, bottom: inProject ? 24 : 0 }}>
      {widget ? <Details widget={widget} /> : (
        <div className="scroll"><div className="browse">
          <div className="title"><h1>Library</h1><button className="icon" aria-label="Close the library" title="Close" onClick={() => turn(() => set({ library: null }))}><X size={17} /></button></div>
          <Gallery autoFocus />
        </div></div>
      )}
    </div>
  )
}
