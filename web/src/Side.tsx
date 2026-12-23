import { useMemo, useState } from 'react'
import { editors } from './editor'
import { commandsIn } from './qml'
import { Explorer } from './Explorer'
import { flush, get, open, toast, useStore } from './store'

function Search() {
  const files = useStore((s) => s.project!.files)
  const [q, setQ] = useState('')
  const [to, setTo] = useState('')
  const [exact, setExact] = useState(false)
  const flags = exact ? 'g' : 'gi'
  const re = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags) : null
  const hits = useMemo(() => {
    if (!re) return []
    const out: { path: string; line: number; column: number; text: string; size: number }[] = []
    for (const path of Object.keys(files).sort()) {
      const text = files[path]
      if (typeof text !== 'string') continue
      text.split('\n').forEach((row, n) => { for (const m of row.matchAll(re)) if (out.length < 500) out.push({ path, line: n + 1, column: m.index + 1, text: row, size: m[0].length }) })
    }
    return out
  }, [files, q, exact])
  const paths = [...new Set(hits.map((h) => h.path))]
  const replaceAll = () => {
    flush()
    for (const path of paths) {
      const text = String(get().project!.files[path])
      editors.replace(path, 0, text.length, text.replace(re!, () => to))
    }
    toast(`Replaced ${hits.length} in ${paths.length} ${paths.length === 1 ? 'file' : 'files'}`)
  }
  return (
    <>
      <div className="head"><span className="grow">Search</span><button className={`icon s ${exact ? 'on' : ''}`} aria-pressed={exact} title="Match case" aria-label="Match case" onClick={() => setExact(!exact)} style={{ fontWeight: 600 }}>Aa</button></div>
      <div className="find" style={{ display: 'grid', gap: 6 }}>
        <input autoFocus className="field" placeholder="Search" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ display: 'flex', gap: 6 }}>
          <input className="field" placeholder="Replace" aria-label="Replace with" value={to} onChange={(e) => setTo(e.target.value)} />
          <button className="btn" disabled={!hits.length} onClick={replaceAll}>All</button>
        </div>
        {q && <span className="mut">{hits.length ? `${hits.length}${hits.length === 500 ? '+' : ''} in ${paths.length} ${paths.length === 1 ? 'file' : 'files'}` : 'No results'}</span>}
      </div>
      <div className="scroll"><div className="tree">
        {paths.map((path) => (
          <div key={path}>
            <div className="node" style={{ paddingLeft: 8, fontWeight: 600 }}><span className="cut">{path}</span></div>
            {hits.filter((h) => h.path === path).map((h, n) => (
              <button key={n} className="node" style={{ paddingLeft: 16 }} onClick={() => open(path, h.line, h.column)}>
                <span className="mono cut">{h.text.slice(Math.max(0, h.column - 14), h.column - 1).trimStart()}<mark style={{ background: 'var(--select)', color: 'inherit' }}>{h.text.slice(h.column - 1, h.column - 1 + h.size)}</mark>{h.text.slice(h.column - 1 + h.size)}</span>
              </button>
            ))}
          </div>
        ))}
      </div></div>
    </>
  )
}

function Commands() {
  const files = useStore((s) => s.project!.files)
  const found = useMemo(() => Object.entries(files).flatMap(([path, text]) => (typeof text === 'string' && /\.(qml|js)$/.test(path) ? commandsIn(text).map((c) => ({ path, ...c })) : [])), [files])
  return (
    <>
      <div className="head">Commands</div>
      <div className="scroll"><div className="tree">
        {found.map((c, n) => (
          <button key={n} className="node" style={{ paddingLeft: 8, height: 40 }} onClick={() => open(c.path, c.line)}>
            <span style={{ display: 'grid' }}><span className="mono cut">{c.command}</span><span className="mut cut">{c.path}:{c.line}</span></span>
          </button>
        ))}
        {!found.length && <p className="mut" style={{ padding: '4px 8px' }}>This config doesn’t run any commands.</p>}
      </div></div>
    </>
  )
}

export function Side() {
  const tab = useStore((s) => s.prefs.side)
  return tab === 'files' ? <Explorer /> : tab === 'search' ? <Search /> : <Commands />
}
