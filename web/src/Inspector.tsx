import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { editors } from './editor'
import { objectAt, propsOf, scan, type Prop } from './qml'
import { Pill } from './motion'
import { flush, get, HARDWARE, set, setHardware, useStore, type Hardware } from './store'
import { PALETTES, themeFile } from './palettes'
import { Select } from './Select'
import { Switch } from './ui'

const PROFILES = ['Saver', 'Balanced', 'Performance'].map((label, n) => ({ value: String(n), label }))

const words = (name: string) => name.replace(/^.*\./, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()).replace(/ [A-Z]/g, (c) => c.toLowerCase())
const hex6 = (v: string) => (/^#[\da-f]{3}$/i.test(v) ? '#' + [...v.slice(1)].map((c) => c + c).join('') : /^#[\da-f]{8}$/i.test(v) ? '#' + v.slice(3) : /^#[\da-f]{6}$/i.test(v) ? v : '#000000')

/** Looks the value up again before writing, because its position moves as you type. */
function write(path: string, owner: { type: string; line: number }, prop: Prop, value: string) {
  flush()
  const text = String(get().project!.files[path])
  const s = scan(text)
  const obj = s.flat.find((o) => o.type === owner.type && o.line === owner.line)
  const now = obj && propsOf(text, s, obj).find((p) => p.name === prop.name && p.line === prop.line)
  if (now && now.value !== value) editors.replace(path, now.from, now.to, value)
}

function Text({ value, onDone, label, bad }: { value: string; onDone: (v: string) => void; label: string; bad?: (v: string) => boolean }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const done = () => (draft === value ? undefined : bad?.(draft) ? setDraft(value) : onDone(draft))
  return <input className="field" aria-label={label} spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') setDraft(value) }} />
}

function NumberField({ value, onChange, name }: { value: string; onChange: (v: string) => void; name: string }) {
  const start = useRef({ x: 0, v: 0 })
  const step = value.includes('.') ? 0.05 : 1
  const show = (n: number) => String(+n.toFixed(3))
  return (
    <>
      <label className="scrub cut" title={`${name}. Drag to change.`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, v: +value } }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) onChange(show(start.current.v + Math.round((e.clientX - start.current.x) / 2) * step)) }}>{words(name)}</label>
      <NumberInput value={value} onChange={onChange} name={name} step={step} show={show} />
    </>
  )
}
function NumberInput({ value, onChange, name, step, show }: { value: string; onChange: (v: string) => void; name: string; step: number; show: (n: number) => string }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const done = () => (/^-?\d+(\.\d+)?$/.test(draft.trim()) ? onChange(draft.trim()) : setDraft(value))
  return <input className="field" inputMode="decimal" aria-label={name} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done}
    onKeyDown={(e) => {
      if (e.key === 'Enter') done()
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onChange(show(+value + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1))) }
    }} />
}

function ColorField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="swatch">
      <input type="color" aria-label={`${label} color`} value={hex6(value)} onChange={(e) => onChange(/^#[\da-f]{8}$/i.test(value) ? '#' + value.slice(1, 3) + e.target.value.slice(1) : e.target.value)} />
      <Text label={`${label} value`} value={value} onDone={onChange} bad={(v) => !/^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$|^[a-z]+$/i.test(v)} />
    </div>
  )
}

function PropRow({ path, owner, prop }: { path: string; owner: { type: string; line: number }; prop: Prop }) {
  const change = (v: string) => write(path, owner, prop, v)
  return (
    <div className="row">
      {prop.kind === 'number' ? <NumberField name={prop.name} value={prop.value} onChange={change} /> : (
        <>
          <span className="cut" title={prop.name}>{words(prop.name)}</span>
          {prop.kind === 'color' ? <ColorField label={prop.name} value={prop.value} onChange={change} />
            : prop.kind === 'bool' ? <Switch label={prop.name} on={prop.value === 'true'} onChange={(v) => change(String(v))} />
            : <Text label={prop.name} value={prop.value} onDone={(v) => change(v.replace(/\\?"/g, '\\"'))} />}
        </>
      )}
    </div>
  )
}

function Properties() {
  const project = useStore((s) => s.project)!
  const pos = useStore((s) => s.pos)
  const path = project.active
  const text = /\.qml$/.test(path) ? String(project.files[path] ?? '') : ''
  const tree = scan(text)
  const obj = objectAt(tree, pos) ?? tree.roots[0]
  const props = useMemo(() => (obj ? propsOf(text, tree, obj) : []), [tree, obj])
  const theme = useMemo(() => themeFile(project.files), [project.files])
  const usable = theme && ['ground', 'ink', 'accent'].every((n) => theme.colors.some((c) => c.name === n))
  return (
    <>
      <div className="sec">
        <h3><span className="cut">{obj ? obj.type : 'Properties'}{obj?.id && <span className="mut" style={{ fontWeight: 400 }}> {obj.id}</span>}</span></h3>
        {obj && props.map((p) => <PropRow key={`${path}:${obj.start}:${p.name}`} path={path} owner={obj} prop={p} />)}
        {!props.length && <p className="mut">{obj ? 'No fixed values here. Put the cursor in another object.' : 'Open a QML file to edit its values.'}</p>}
      </div>
      {theme && theme.file !== path && (
        <div className="sec">
          <h3>Theme</h3>
          {theme.colors.map((c) => <PropRow key={c.name} path={theme.file} owner={theme.owner} prop={c} />)}
        </div>
      )}
      {theme && usable && (
        <div className="sec">
          <h3>Palettes</h3>
          <div className="pals">{PALETTES.map(([name, [ground, ink, accent]]) => (
            <button key={name} title={name} aria-label={`Use the ${name} palette`} onClick={() => { for (const [k, v] of Object.entries({ ground, ink, accent })) write(theme.file, theme.owner, theme.colors.find((c) => c.name === k)!, v) }}>
              <i style={{ background: ground, flex: 2 }} /><i style={{ background: ink }} /><i style={{ background: accent }} />
            </button>
          ))}</div>
        </div>
      )}
    </>
  )
}

const Range = ({ label, value, onChange, off }: { label: string; value: number; onChange: (v: number) => void; off?: boolean }) => (
  <div className="row"><span>{label}</span><div className="slide"><input type="range" aria-label={label} min={0} max={100} value={value} disabled={off} style={{ ['--v' as string]: `${value}%` }} onChange={(e) => onChange(+e.target.value)} /><output>{value}%</output></div></div>
)

const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="row"><span>{label}</span>{children}</div>

function HardwarePanel() {
  const h = useStore((s) => s.hardware)
  const flip = (label: string, key: { [K in keyof Hardware]: Hardware[K] extends boolean ? K : never }[keyof Hardware]) => <Switch label={label} on={h[key]} onChange={(v) => setHardware({ [key]: v })} />
  const text = (label: string, key: 'title' | 'artist' | 'wifiName' | 'notifyTitle' | 'notifyBody') => <Row label={label}><input className="field" aria-label={label} value={h[key]} onChange={(e) => setHardware({ [key]: e.target.value })} /></Row>
  const level = (label: string, key: 'battery' | 'volume' | 'cpu' | 'memory') => <Range label={label} value={h[key]} onChange={(v) => setHardware({ [key]: v })} />
  return (
    <>
      <div className="sec">
        <h3>Battery{flip('Has a battery', 'hasBattery')}</h3>
        {h.hasBattery && <>{level('Level', 'battery')}<Row label="Charging">{flip('Charging', 'charging')}</Row></>}
      </div>
      <div className="sec">
        <h3>Speakers{flip('Has speakers', 'hasSpeakers')}</h3>
        {h.hasSpeakers && <>{level('Volume', 'volume')}<Row label="Muted">{flip('Muted', 'muted')}</Row></>}
      </div>
      <div className="sec">
        <h3>Music{flip('Has a player', 'hasPlayer')}</h3>
        {h.hasPlayer && <><Row label="Playing">{flip('Playing', 'playing')}</Row>{text('Title', 'title')}{text('Artist', 'artist')}</>}
      </div>
      <div className="sec">
        <h3>Notifications</h3>
        {text('Heading', 'notifyTitle')}{text('Text', 'notifyBody')}
        <Row label="Urgent">{flip('Urgent', 'notifyUrgent')}</Row>
        <button className="btn" onClick={() => setHardware({ sent: h.sent + 1 })}>Send</button>
      </div>
      <div className="sec">
        <h3>Network</h3>
        <Row label="Wi-Fi">{flip('Wi-Fi', 'wifi')}</Row>
        {h.wifi && text('Connected to', 'wifiName')}
        <Row label="Bluetooth">{flip('Bluetooth', 'bluetooth')}</Row>
      </div>
      <div className="sec">
        <h3>System</h3>
        {level('Processor', 'cpu')}{level('Memory', 'memory')}
        <Row label="Power mode"><Select className="field" label="Power mode" value={String(h.profile)} options={PROFILES} onChange={(v) => setHardware({ profile: +v })} /></Row>
        <Row label="Tray icons">{flip('Tray icons', 'trayIcons')}</Row>
      </div>
      <div className="sec">
        <h3>Workspace</h3>
        <div className="seg" role="group" aria-label="Focused workspace" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)' }}>{[1, 2, 3, 4, 5].map((n) => <button key={n} aria-pressed={h.workspace === n} onClick={() => setHardware({ workspace: n })}>{n}</button>)}<Pill at={h.workspace} /></div>
      </div>
      <div className="sec">
        <h3>Situations</h3>
        <div className="chips">
          <button className="btn" onClick={() => setHardware({ hasBattery: true, battery: 4, charging: false })}>Low battery</button>
          <button className="btn" onClick={() => setHardware({ hasBattery: false })}>Desktop PC</button>
          <button className="btn" onClick={() => setHardware({ hasPlayer: true, title: 'A very long track title that keeps going well past the edge', artist: 'An artist with an equally long name' })}>Long title</button>
          <button className="btn" onClick={() => setHardware({ hasBattery: false, hasSpeakers: false, hasPlayer: false, hasWifi: false, hasBluetooth: false, trayIcons: false })}>Nothing connected</button>
          <button className="btn" onClick={() => set({ hardware: { ...HARDWARE, sent: h.sent } })}>Reset</button>
        </div>
      </div>
    </>
  )
}

export function Inspector() {
  const [tab, setTab] = useState<'props' | 'hardware'>('props')
  return (
    <aside className="insp" aria-label="Inspector">
      <div className="itabs"><button aria-pressed={tab === 'props'} onClick={() => setTab('props')}>Properties</button><button aria-pressed={tab === 'hardware'} onClick={() => setTab('hardware')}>Hardware</button><Pill at={tab} /></div>
      <div key={tab} className="scroll appear">{tab === 'props' ? <Properties /> : <HardwarePanel />}</div>
    </aside>
  )
}
