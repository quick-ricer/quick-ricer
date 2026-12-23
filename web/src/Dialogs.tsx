import { Copy } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { COMMANDS, exportFile, exportImage, exportProject, keyLabel, openGitHub } from './actions'
import { basename, dirname, fail, get, open, set, setPrefs, setTheme, shownTheme, toast, useStore } from './store'
import { themeOf, THEMES, type Theme } from './themes'
import { Pill } from './motion'
import { Dialog, Seg, Switch } from './ui'

const close = () => set({ dialog: null })
const Copyable = ({ text }: { text: string }) => (
  <div className="cmd"><code>{text}</code><button className="icon s" aria-label="Copy" title="Copy" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copied'), fail)}><Copy size={13} /></button></div>
)

function Export() {
  const project = useStore((s) => s.project)!
  const running = useStore((s) => s.status !== 'loading' && s.prefs.view !== 'code')
  const [kind, setKind] = useState<'zip' | 'file' | 'png'>('zip')
  const [name, setName] = useState(project.name)
  const [busy, setBusy] = useState(false)
  const safe = name.trim().replace(/[^\w.-]+/g, '-') || 'config'
  const go = async () => {
    setBusy(true)
    try {
      await (kind === 'zip' ? exportProject(safe) : kind === 'png' ? exportImage(safe) : exportFile(project.active))
      if (kind !== 'zip') close()
    } catch (e) { fail(e) }
    setBusy(false)
  }
  const option = (v: typeof kind, text: string, note: string, off = false) => (
    <label className="opt" style={off ? { opacity: 0.45 } : undefined}><input type="radio" name="kind" checked={kind === v} disabled={off} onChange={() => setKind(v)} /><span className="grow">{text}</span><span className="mut cut">{note}</span></label>
  )
  return (
    <Dialog title="Export" footer={<><button className="btn" onClick={close}>Close</button><button className="btn go" disabled={busy} onClick={go}>Export</button></>}>
      <section>
        <div>
          {option('zip', 'Whole project', `${Object.keys(project.files).length} ${Object.keys(project.files).length === 1 ? 'file' : 'files'}, .zip`)}
          {option('file', 'This file', project.active ? basename(project.active) : 'No file open', !project.active)}
          {option('png', 'Picture of the preview', running ? '.png' : 'Show the preview first', !running)}
        </div>
        {kind !== 'file' && <label style={{ display: 'grid', gap: 5 }}>Name<input className="field" value={name} spellCheck={false} onChange={(e) => setName(e.target.value)} /></label>}
        {kind === 'zip' && <div style={{ display: 'grid', gap: 5 }}>Run it with Quickshell<Copyable text={`unzip ${safe}.zip -d ~/.config/quickshell && qs -c ${safe}`} /></div>}
      </section>
    </Dialog>
  )
}

function GitHub() {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const go = async () => {
    setBusy(true)
    setProblem('')
    try { await openGitHub(url.trim()); close() } catch (e) { setProblem(e instanceof TypeError ? 'Couldn’t reach GitHub. Check your connection.' : e instanceof Error ? e.message : String(e)) }
    setBusy(false)
  }
  return (
    <Dialog title="Open from GitHub" footer={<><button className="btn" onClick={close}>Cancel</button><button className="btn go" disabled={busy || !/github\.com\/[^/]+\/[^/]+/.test(url)} onClick={go}>{busy ? 'Opening…' : 'Open'}</button></>}>
      <section>
        <label style={{ display: 'grid', gap: 5 }}>Repository or folder address<input autoFocus className="field" placeholder="https://github.com/user/dotfiles/tree/main/quickshell" value={url} spellCheck={false} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} /></label>
        {problem && <p role="alert" style={{ color: 'var(--err)' }}>{problem}</p>}
      </section>
    </Dialog>
  )
}

/** A tiny editor in the theme's own colors. */
function Mini({ x }: { x: Theme }) {
  const bar = (y: number, ...parts: [number, number, string][]) => parts.map(([at, w, c]) => <rect key={`${y}-${at}`} x={at} y={y} width={w} height="4" rx="2" fill={c} />)
  return (
    <span className="mini">
      <span style={{ background: x.panel, borderRight: `1px solid ${x.line}`, padding: '10px 6px', display: 'grid', gap: 5, alignContent: 'start' }}><i style={{ height: 4, borderRadius: 2, background: x.acc }} />{[0, 1, 2].map((n) => <i key={n} style={{ height: 4, borderRadius: 2, background: x.mut, opacity: 0.55 }} />)}</span>
      <svg viewBox="0 0 98 68" preserveAspectRatio="xMinYMin slice" style={{ background: x.editor }} aria-hidden>
        {bar(12, [8, 16, x.key], [28, 26, x.type])}{bar(22, [8, 30, x.type])}{bar(32, [16, 18, x.prop], [38, 12, x.num])}{bar(42, [16, 14, x.prop], [34, 34, x.str])}{bar(52, [16, 40, x.com])}
      </svg>
    </span>
  )
}

function Settings() {
  const p = useStore((s) => s.prefs)
  const shown = useStore(shownTheme)
  return (
    <Dialog title="Settings" className="wide">
      <section className="scroll" style={{ gap: 4 }}>
        <h3 style={{ marginBottom: 2 }}>Editor</h3>
        <div className="set"><span>Code size</span><Seg label="Code size" value={String(p.fontSize)} onChange={(v) => setPrefs({ fontSize: +v })} options={[['12', '12'], ['13', '13'], ['14', '14'], ['16', '16']]} /></div>
        <div className="set"><span>Wrap lines</span><Switch label="Wrap lines" on={p.wrap} onChange={(wrap) => setPrefs({ wrap })} /></div>
        <div className="set"><span>Save as I type</span><Switch label="Save as I type" on={p.autosave} onChange={(autosave) => setPrefs({ autosave })} /></div>
        <h3 style={{ margin: '14px 0 2px' }}>Theme</h3>
        <div className="set"><span>Match my system</span><Switch label="Match my system" on={p.system} onChange={(system) => setPrefs({ system, theme: shown.id })} /></div>
        <div className="themes" style={{ marginTop: 6 }}>
          {THEMES.map((x) => <button key={x.id} aria-pressed={x.id === shown.id} title={x.by ? `${x.name}, colors by ${x.by}` : x.name} onClick={() => setTheme(x.id)}><Mini x={x} /><span className="cut">{x.name}</span></button>)}
        </div>
      </section>
    </Dialog>
  )
}

const CREDITS: [string, string, string][] = [
  ['Quickshell', 'outfoxxed and contributors', 'https://quickshell.org'],
  ['qmlbox', 'OminduD, Qt running in the browser', 'https://github.com/OminduD/qmlbox'],
  ['Qt', 'The Qt Company and the Qt Project', 'https://www.qt.io'],
  ['CodeMirror', 'Marijn Haverbeke and contributors', 'https://codemirror.net'],
  ['Lucide', 'Icons, Lucide contributors', 'https://lucide.dev'],
  ['Inter', 'Rasmus Andersson', 'https://rsms.me/inter'],
  ['JetBrains Mono', 'JetBrains', 'https://www.jetbrains.com/lp/mono'],
  ['Themes', [...new Set(THEMES.map((x) => x.by).filter(Boolean))].join(', '), ''],
]
const About = () => (
  <Dialog title="About quick-ricer">
    <section className="scroll" style={{ gap: 0 }}>
      <p style={{ paddingBottom: 10 }}>Free software under the GPL 3.0. <a href="https://github.com/quick-ricer/quick-ricer" target="_blank" rel="noreferrer">Source code</a></p>
      {CREDITS.map(([name, who, url]) => <div key={name} className="row" style={{ alignItems: 'start', padding: '5px 0', gridTemplateColumns: '112px minmax(0, 1fr)' }}><b style={{ fontWeight: 600 }}>{url ? <a href={url} target="_blank" rel="noreferrer">{name}</a> : name}</b><span>{who}</span></div>)}
    </section>
  </Dialog>
)

const Shortcuts = () => (
  <Dialog title="Keyboard shortcuts">
    <section style={{ gap: 0, maxHeight: '60vh', overflow: 'auto' }}>{COMMANDS.filter((c) => c.keys && !c.hidden).map((c) => <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0' }}><span>{c.title}</span><kbd>{keyLabel(c.keys!)}</kbd></div>)}</section>
  </Dialog>
)

/** Subsequence match. Consecutive letters and word starts rank higher. */
function score(text: string, q: string): number {
  let at = 0, total = 0, run = 0
  const low = text.toLowerCase()
  for (const c of q.toLowerCase().replaceAll(' ', '')) {
    const next = low.indexOf(c, at)
    if (next < 0) return -1
    run = next === at ? run + 1 : 0
    total += 1 + run * 2 + (next === 0 || /[\s/._-]/.test(low[next - 1]) ? 3 : 0)
    at = next + 1
  }
  return total - text.length / 100
}

type Kind = 'commands' | 'files' | 'themes'
const HINT = { commands: 'Type a command', files: 'Go to file', themes: 'Choose a theme' }

function Palette({ kind }: { kind: Kind }) {
  const files = useStore((s) => s.project?.files)
  const start = useMemo(() => shownTheme(get()).id, [])
  const [q, setQ] = useState('')
  const [at, setAt] = useState(kind === 'themes' ? THEMES.findIndex((x) => x.id === start) : 0)
  const list = useRef<HTMLUListElement>(null)
  const items = useMemo(() => {
    const all = kind === 'files' ? Object.keys(files ?? {}).map((p) => ({ key: p, text: p, label: basename(p), note: dirname(p), keys: '', run: () => open(p) }))
      : kind === 'themes' ? THEMES.map((x) => ({ key: x.id, text: x.name, label: x.name, note: '', keys: '', run: () => setTheme(x.id) }))
      : COMMANDS.filter((c) => !c.hidden && c.id !== 'palette' && !c.off?.()).map((c) => ({ key: c.id, text: c.title, label: c.title, note: '', keys: c.keys ?? '', run: c.run }))
    return q ? all.map((i) => ({ i, s: score(i.text, q) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.i) : all
  }, [q, kind, files])
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at])
  // The whole app takes on the highlighted theme, and goes back if nothing is chosen.
  const trial = kind === 'themes' ? (items[at]?.key ?? '') : ''
  useEffect(() => { set({ trial }) }, [trial])
  useEffect(() => () => set({ trial: '' }), [])
  const go = (n: number) => { const it = items[n]; if (it) { close(); it.run() } }
  return (
    <Dialog className={kind === 'themes' ? 'pal look' : 'pal'}>
      <input autoFocus role="combobox" aria-expanded aria-controls="pal" aria-activedescendant={items[at] ? `pal-${at}` : undefined} placeholder={HINT[kind]} aria-label={HINT[kind]} value={q} onChange={(e) => { setQ(e.target.value); setAt(0) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt((at + 1) % Math.max(1, items.length)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setAt((at - 1 + items.length) % Math.max(1, items.length)) }
          if (e.key === 'Enter') { e.preventDefault(); go(at) }
        }} />
      <ul id="pal" role="listbox" ref={list}>
        {items.map((it, n) => {
          const theme = kind === 'themes' ? themeOf(it.key) : null
          return <li key={it.key} id={`pal-${n}`} role="option" aria-selected={n === at} onPointerMove={() => n !== at && setAt(n)} onClick={() => go(n)}>
            <span className="cut">{it.label} <span className="mut">{it.note}</span></span>
            {theme && <span className="dots">{[theme.editor, theme.acc, theme.str, theme.num, theme.type].map((c, k) => <i key={k} style={{ background: c }} />)}</span>}
            {it.keys && <kbd>{keyLabel(it.keys)}</kbd>}
          </li>
        })}
        {!items.length && <li className="mut">Nothing matches.</li>}
        <Pill as="li" at={`${at} ${items[at]?.key} ${items.length}`} />
      </ul>
    </Dialog>
  )
}

export function Dialogs() {
  const d = useStore((s) => s.dialog)
  if (!d) return null
  switch (d.kind) {
    case 'export': return <Export />
    case 'github': return <GitHub />
    case 'settings': return <Settings />
    case 'shortcuts': return <Shortcuts />
    case 'palette': return <Palette key="p" kind="commands" />
    case 'files': return <Palette key="f" kind="files" />
    case 'themes': return <Palette key="t" kind="themes" />
    case 'about': return <About />
    case 'confirm': return <Dialog title={d.title} footer={<><button className="btn" onClick={close}>Cancel</button><button className="btn go" onClick={() => { close(); d.run() }}>{d.ok}</button></>}><section>{d.text}</section></Dialog>
  }
}
