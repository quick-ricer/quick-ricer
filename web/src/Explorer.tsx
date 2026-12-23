import { ChevronRight, ChevronsDownUp, File, FileCode2, FileCog, FileImage, FilePlus2, FileText, Folder, FolderOpen, FolderPlus, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { command, exportFile } from './actions'
import { readList } from './disk'
import { editors } from './editor'
import { useGlide } from './motion'
import { objectAt, scan } from './qml'
import { basename, createFile, createFolder, dirname, duplicate, fail, importFiles, isDirty, join, move, nameProblem, open, remove, set, toast, useStore } from './store'
import { Popup, type Item } from './ui'

interface Node { path: string; name: string; folder: boolean; depth: number }
type Edit = { kind: 'file' | 'folder' | 'rename'; at: string } | null

function fileIcon(name: string) {
  if (/\.qml$/.test(name)) return <FileCode2 size={14} color="var(--c-type)" />
  if (/\.(png|jpe?g|svg|webp|gif)$/i.test(name)) return <FileImage size={14} color="var(--c-str)" />
  if (/\.(js|mjs|json|conf|ini|toml)$/.test(name)) return <FileCog size={14} color="var(--c-num)" />
  if (/\.(md|txt)$/.test(name)) return <FileText size={14} color="var(--mut)" />
  return <File size={14} color="var(--mut)" />
}

function flatten(paths: string[], folders: string[], shut: Set<string>): Node[] {
  const all = new Map<string, boolean>()
  for (const f of folders) for (let d = f; d; d = dirname(d)) all.set(d, true)
  for (const p of paths) { all.set(p, false); for (let d = dirname(p); d; d = dirname(d)) all.set(d, true) }
  const kids = new Map<string, Node[]>()
  for (const [path, folder] of all) {
    const dir = dirname(path)
    kids.set(dir, [...(kids.get(dir) ?? []), { path, name: basename(path), folder, depth: path.split('/').length - 1 }])
  }
  const out: Node[] = []
  const walk = (dir: string) => {
    for (const n of (kids.get(dir) ?? []).sort((a, b) => +b.folder - +a.folder || a.name.localeCompare(b.name, undefined, { numeric: true }))) {
      out.push(n)
      if (n.folder && !shut.has(n.path)) walk(n.path)
    }
  }
  walk('')
  return out
}

function NameInput({ start, icon, depth, check, done }: { start: string; icon: React.ReactNode; depth: number; check: (v: string) => string; done: (v: string | null) => void }) {
  const [value, setValue] = useState(start)
  const [touched, setTouched] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  const over = useRef(false)
  const finish = (v: string | null) => { if (!over.current) { over.current = true; done(v) } }
  useEffect(() => { ref.current!.focus(); ref.current!.setSelectionRange(0, start.includes('.') ? start.lastIndexOf('.') : start.length) }, [])
  const problem = touched && value !== start ? check(value.trim()) : ''
  return (
    <div className="node" style={{ paddingLeft: 8 + depth * 14 + 18 }}>
      {icon}
      <input ref={ref} value={value} aria-label="Name" spellCheck={false} onChange={(e) => { setValue(e.target.value); setTouched(true) }}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') finish(null); if (e.key === 'Enter') { if (value.trim() === start) finish(null); else if (check(value.trim())) setTouched(true); else finish(value.trim()) } }}
        onBlur={() => finish(value.trim() && value.trim() !== start && !check(value.trim()) ? value.trim() : null)} />
      {problem && <div className="note" role="alert">{problem}</div>}
    </div>
  )
}

export function Explorer() {
  const project = useStore((s) => s.project)!
  const selected = useStore((s) => s.selected)
  const problems = useStore((s) => s.problems)
  const [shut, setShut] = useState(new Set<string>())
  const [edit, setEdit] = useState<Edit>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; node: Node | null } | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const tree = useRef<HTMLDivElement>(null)
  const paths = Object.keys(project.files)
  const nodes = useMemo(() => flatten(paths, project.folders, shut), [paths.join('\n'), project.folders, shut])
  const bad = new Set(problems.map((p) => p.path))
  const folder = (path: string) => (path in project.files ? dirname(path) : path)
  const show = (path: string) => setShut((s) => { const n = new Set(s); for (let d = path; d; d = dirname(d)) n.delete(d); return n })
  const toggle = (path: string) => setShut((s) => { const n = new Set(s); n.has(path) ? n.delete(path) : n.add(path); return n })
  const begin = (kind: 'file' | 'folder', into: string) => { show(into); setEdit({ kind, at: into }) }

  useEffect(() => {
    const start = (e: Event) => { const { kind, into } = (e as CustomEvent).detail; begin(kind, into) }
    addEventListener('explorer', start)
    return () => removeEventListener('explorer', start)
  }, [])
  useEffect(() => { show(dirname(project.active)) }, [project.active])

  const finish = (value: string | null) => {
    const e = edit!
    setEdit(null)
    if (value) {
      if (e.kind === 'file') createFile(join(e.at, value))
      else if (e.kind === 'folder') createFolder(join(e.at, value))
      else move(e.at, join(dirname(e.at), value)).catch(fail)
    }
    tree.current?.focus()
  }

  const items = (node: Node | null): Item[] => {
    const into = node ? (node.folder ? node.path : dirname(node.path)) : ''
    const add: Item[] = [{ label: 'New file', run: () => begin('file', into) }, { label: 'New folder', run: () => begin('folder', into) }]
    if (!node) return [...add, 'line', { label: 'Add files…', run: command('add-files').run }, { label: 'Export project…', run: command('export').run }]
    return [
      ...add, 'line',
      { label: 'Rename', keys: 'F2', run: () => setEdit({ kind: 'rename', at: node.path }) },
      ...(node.folder ? [] : [{ label: 'Duplicate', run: () => duplicate(node.path) } as Item]),
      { label: 'Delete', keys: 'Delete', run: () => remove(node.path) },
      'line',
      { label: 'Copy path', run: () => navigator.clipboard.writeText(node.path).then(() => toast('Copied the path'), fail) },
      ...(node.folder ? [] : [{ label: 'Export file', run: () => exportFile(node.path).catch(fail) } as Item]),
    ]
  }

  const keys = (e: KeyboardEvent) => {
    if (edit) return
    const at = nodes.findIndex((n) => n.path === selected)
    const node = nodes[at]
    const go = (n?: Node) => { if (n) { set({ selected: n.path }); tree.current?.querySelector(`[data-path="${CSS.escape(n.path)}"]`)?.scrollIntoView({ block: 'nearest' }) } }
    if (e.key === 'ArrowDown') go(nodes[at + 1] ?? nodes[0])
    else if (e.key === 'ArrowUp') go(nodes[at - 1] ?? nodes[nodes.length - 1])
    else if (e.key === 'ArrowRight' && node?.folder) shut.has(node.path) ? toggle(node.path) : go(nodes[at + 1])
    else if (e.key === 'ArrowLeft' && node) node.folder && !shut.has(node.path) ? toggle(node.path) : go(nodes.find((n) => n.path === dirname(node.path)))
    else if (e.key === 'Enter' && node) node.folder ? toggle(node.path) : open(node.path)
    else if (e.key === 'F2' && node) setEdit({ kind: 'rename', at: node.path })
    else if ((e.key === 'Delete' || (e.key === 'Backspace' && e.metaKey)) && node) remove(node.path)
    else return
    e.preventDefault()
  }

  const drop = async (e: DragEvent, into: string) => {
    e.preventDefault()
    e.stopPropagation()
    setOver(null)
    const from = e.dataTransfer.getData('text/x-path')
    if (from) {
      const to = join(into, basename(from))
      if (to === from || into === from || into.startsWith(from + '/')) return
      const problem = nameProblem(to)
      if (problem) toast(problem)
      else move(from, to).catch(fail)
    } else if (e.dataTransfer.files.length) readList(e.dataTransfer.files).then((f) => importFiles(f, into)).catch(fail)
  }
  const target = (into: string) => ({
    onDragOver: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(into) },
    onDrop: (e: DragEvent) => drop(e, into),
  })

  const row = (n: Node) => {
    if (edit?.kind === 'rename' && edit.at === n.path) return <NameInput key={n.path} start={n.name} depth={n.depth} icon={n.folder ? <Folder size={14} /> : fileIcon(n.name)} check={(v) => (v.includes('/') ? 'Names can’t contain a slash.' : nameProblem(join(dirname(n.path), v), n.path))} done={finish} />
    const dirty = !n.folder && isDirty(project, n.path)
    const isBad = n.folder ? shut.has(n.path) && [...bad].some((b) => b.startsWith(n.path + '/')) : bad.has(n.path)
    return (
      <div key={n.path} data-path={n.path} role="treeitem" aria-selected={selected === n.path} aria-expanded={n.folder ? !shut.has(n.path) : undefined} aria-level={n.depth + 1}
        className={`node ${selected === n.path ? 'sel' : ''} ${isBad ? 'bad' : ''} ${over === n.path && n.folder ? 'drop' : ''}`} style={{ paddingLeft: 8 + n.depth * 14 }} title={n.path}
        draggable onDragStart={(e) => e.dataTransfer.setData('text/x-path', n.path)} onDragEnd={() => setOver(null)} {...target(n.folder ? n.path : dirname(n.path))}
        onClick={() => { set({ selected: n.path }); n.folder ? toggle(n.path) : open(n.path); tree.current?.focus({ preventScroll: true }) }}
        onDoubleClick={() => !n.folder && editors.view?.focus()}
        onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); set({ selected: n.path }); setMenu({ x: e.clientX, y: e.clientY, node: n }) }}>
        <span style={{ width: 12, flex: 'none' }}>{n.folder && <ChevronRight size={12} className={`turns ${shut.has(n.path) ? '' : 'open'}`} />}</span>
        {n.folder ? (shut.has(n.path) ? <Folder size={14} color="var(--mut)" /> : <FolderOpen size={14} color="var(--mut)" />) : fileIcon(n.name)}
        <span className="cut grow">{n.name}</span>
        {dirty && <span className="dot" title="Not saved" />}
      </div>
    )
  }

  const adding = edit && edit.kind !== 'rename' ? edit : null
  const input = adding && <NameInput key="new" start="" depth={adding.at ? adding.at.split('/').length : 0} icon={adding.kind === 'folder' ? <Folder size={14} /> : <FileCode2 size={14} />} check={(v) => nameProblem(join(adding.at, v))} done={finish} />
  const into = folder(selected)

  return (
    <>
      <div className="head">
        <span className="grow cut">{project.name}</span>
        <button className="icon s" title="New file" aria-label="New file" onClick={() => begin('file', into)}><FilePlus2 size={14} /></button>
        <button className="icon s" title="New folder" aria-label="New folder" onClick={() => begin('folder', into)}><FolderPlus size={14} /></button>
        <button className="icon s" title="Add files from your computer" aria-label="Add files" onClick={command('add-files').run}><Upload size={14} /></button>
        <button className="icon s" title="Collapse all" aria-label="Collapse all" onClick={() => setShut(new Set(nodes.filter((n) => n.folder).map((n) => n.path)))}><ChevronsDownUp size={14} /></button>
      </div>
      <div className="scroll" {...target('')} onDragLeave={() => setOver(null)} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, node: null }) }}>
        <div ref={tree} className="tree" role="tree" aria-label="Files" tabIndex={0} onKeyDown={keys}>
          {adding?.at === '' && input}
          {nodes.map((n) => (adding && adding.at === n.path ? [row(n), input] : row(n)))}
        </div>
      </div>
      <Outline />
      {menu && <Popup at={menu} items={items(menu.node)} close={() => setMenu(null)} />}
    </>
  )
}

const ROW = 26

function Outline() {
  const path = useStore((s) => s.project!.active)
  const data = useStore((s) => s.project!.files[s.project!.active])
  const pos = useStore((s) => s.pos)
  const [shown, setShown] = useState(true)
  const [view, setView] = useState({ top: 0, height: 400 })
  const box = useRef<HTMLDivElement>(null)
  const sub = useRef<HTMLDivElement>(null)
  const kept = useGlide(sub, 'height', shown, { shut: 31 })
  const text = kept && /\.qml$/.test(path) ? String(data) : ''
  const tree = scan(text)
  const here = shown ? tree.flat.indexOf(objectAt(tree, pos)!) : -1
  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(() => setView((v) => ({ ...v, height: el.clientHeight })))
    watch.observe(el)
    return () => watch.disconnect()
  }, [kept])
  useEffect(() => {
    const el = box.current
    if (!el || here < 0) return
    if (here * ROW < el.scrollTop) el.scrollTop = here * ROW
    else if ((here + 1) * ROW > el.scrollTop + el.clientHeight) el.scrollTop = (here + 1) * ROW - el.clientHeight
  }, [here])
  const from = Math.max(0, Math.floor(view.top / ROW) - 6)
  const rows = tree.flat.slice(from, from + Math.ceil(view.height / ROW) + 12)
  return (
    <div ref={sub} className="sub" style={shown ? { flex: '0 1 42%', minHeight: 0, display: 'flex', flexDirection: 'column' } : undefined}>
      <button aria-expanded={shown} onClick={() => setShown(!shown)}><ChevronRight size={12} className={`turns ${shown ? 'open' : ''}`} />Outline</button>
      {kept && (
        <div ref={box} className="scroll" onScroll={(e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })}><div className="tree" style={{ height: tree.flat.length * ROW + 12, position: 'relative' }}>
          {rows.map((o, n) => (
            <button key={from + n} className={`node ${here === from + n ? 'sel' : ''}`} style={{ position: 'absolute', top: (from + n) * ROW, left: 6, right: 6, width: 'auto', paddingLeft: 8 + o.depth * 12 }} onClick={() => open(path, o.line, o.start - text.lastIndexOf('\n', o.start - 1))}>
              <span className="cut"><span>{o.type}</span>{o.id && <span className="mut"> {o.id}</span>}</span>
            </button>
          ))}
          {!tree.flat.length && <p className="mut" style={{ padding: '4px 8px' }}>No objects in this file.</p>}
        </div></div>
      )}
    </div>
  )
}
