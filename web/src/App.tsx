import { CircleAlert, Code2, Columns2, Eye, Files, Home as HomeIcon, Moon, PanelRight, Search, Settings, SquareTerminal, Sun, LayoutGrid, Trash2, X } from 'lucide-react'
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { command, keyLabel, onKey } from './actions'
import { readList, readZip } from './disk'
import { Dialogs } from './Dialogs'
import { editors } from './editor'
import { Inspector } from './Inspector'
import { Preview } from './Preview'
import { addProject, basename, boot, closeProject, closeTabs, deleteProject, dirtyPaths, fail, importFiles, isDirty, open, openProject, renameProject, set, setPrefs, shownTheme, toast, useStore } from './store'
import { apply } from './themes'
import { Gallery, LibraryPage } from './Library'
import { Side } from './Side'
import { Drag, item, Popup, Seg, type Item } from './ui'

const MENUS: Record<string, () => Item[]> = {
  File: () => [item('new-project'), item('open-folder'), item('open-zip'), ...(command('open-github').hidden ? [] : [item('open-github')]), 'line', item('new-file'), item('new-folder'), item('add-files'), 'line', item('save'), item('save-all'), item('revert'), 'line', item('export'), 'line', item('close-tab'), item('close-project')],
  Edit: () => [item('undo'), item('redo'), 'line', item('find'), item('search'), 'line', item('settings')],
  View: () => [item('palette'), item('go-to-file'), 'line', item('files'), item('library'), item('commands'), 'line', item('view-code'), item('view-split'), item('view-preview'), 'line', item('sidebar'), item('inspector'), item('panel'), 'line', item('zoom-fit'), item('reload'), item('wallpaper'), 'line', item('themes'), item('theme')],
  Help: () => [item('shortcuts'), item('open-sample'), item('open-dusk'), 'line', item('about')],
}

function MenuBar() {
  const [shown, setShown] = useState<{ name: string; x: number; y: number } | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const show = (name: string, el: HTMLElement) => { const r = el.getBoundingClientRect(); setShown({ name, x: r.left, y: r.bottom + 3 }) }
  const names = Object.keys(MENUS)
  return (
    <div ref={bar} role="menubar" style={{ display: 'flex' }} onKeyDown={(e) => {
      if (!shown || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
      const n = (names.indexOf(shown.name) + (e.key === 'ArrowRight' ? 1 : -1) + names.length) % names.length
      show(names[n], bar.current!.children[n] as HTMLElement)
    }}>
      {names.map((name) => <button key={name} role="menuitem" className="menu" aria-haspopup="menu" aria-expanded={shown?.name === name}
        onPointerDown={(e) => { e.stopPropagation(); shown?.name === name ? setTimeout(() => setShown(null)) : setTimeout(() => show(name, e.target as HTMLElement)) }}
        onKeyDown={(e) => { if (['Enter', ' ', 'ArrowDown'].includes(e.key)) { e.preventDefault(); show(name, e.currentTarget) } }}
        onPointerEnter={(e) => shown && shown.name !== name && show(name, e.currentTarget)}>{name}</button>)}
      {shown && <Popup key={shown.name} at={shown} items={MENUS[shown.name]()} close={() => setShown((s) => (s?.name === shown.name ? null : s))} />}
    </div>
  )
}

function Tabs() {
  const p = useStore((s) => s.project)!
  const problems = useStore((s) => s.problems)
  const [menu, setMenu] = useState<{ x: number; y: number; path: string } | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => { bar.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [p.active])
  const same = (path: string) => p.tabs.filter((t) => basename(t) === basename(path)).length > 1
  return (
    <div ref={bar} className="tabs" role="tablist" aria-label="Open files">
      {p.tabs.map((path) => (
        <div key={path} role="tab" tabIndex={0} aria-selected={path === p.active} title={path} className={`tab ${path === p.active ? 'on' : ''} ${problems.some((x) => x.path === path) ? 'bad' : ''}`}
          onClick={() => open(path)} onKeyDown={(e) => e.key === 'Enter' && open(path)} onAuxClick={(e) => e.button === 1 && closeTabs([path])} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, path }) }}>
          <span>{basename(path)}{same(path) && <span className="mut"> {path.split('/').slice(-2, -1)[0] ?? ''}</span>}</span>
          <button className={`x ${isDirty(p, path) ? 'dirty' : ''}`} aria-label={`Close ${basename(path)}`} onClick={(e) => { e.stopPropagation(); closeTabs([path]) }}>{isDirty(p, path) && <span className="dot" />}<X size={12} /></button>
        </div>
      ))}
      {menu && <Popup at={menu} close={() => setMenu(null)} items={[
        { label: 'Close', run: () => closeTabs([menu.path]) }, { label: 'Close others', off: p.tabs.length < 2, run: () => closeTabs(p.tabs.filter((t) => t !== menu.path)) }, { label: 'Close saved', run: () => closeTabs(p.tabs.filter((t) => !isDirty(p, t))) }, { label: 'Close all', run: () => closeTabs(p.tabs) }, 'line',
        { label: 'Copy path', run: () => navigator.clipboard.writeText(menu.path).then(() => toast('Copied the path'), fail) }]} />}
    </div>
  )
}

function Code() {
  const p = useStore((s) => s.project)!
  const problems = useStore((s) => s.problems)
  const host = useRef<HTMLDivElement>(null)
  const data = p.files[p.active]
  const text = typeof data === 'string'
  const [image, setImage] = useState('')
  useEffect(() => {
    editors.mount(host.current!)
    const goto = (e: Event) => { const d = (e as CustomEvent).detail; editors.goto(d.line, d.column) }
    const reset = (e: Event) => editors.forget((e as CustomEvent).detail)
    addEventListener('goto', goto)
    addEventListener('reset-editors', reset)
    return () => { editors.unmount(); removeEventListener('goto', goto); removeEventListener('reset-editors', reset) }
  }, [])
  useEffect(() => { if (text) editors.show(p.id, p.active) }, [p.id, p.active, text])
  useEffect(() => { if (text) editors.mark(problems) }, [problems, p.active, text])
  useEffect(() => {
    if (!(data instanceof Uint8Array) || !/\.(png|jpe?g|webp|gif)$/i.test(p.active)) return setImage('')
    const url = URL.createObjectURL(new Blob([data as BlobPart]))
    setImage(url)
    return () => URL.revokeObjectURL(url)
  }, [data])
  return (
    <>
      <Tabs />
      <div ref={host} className="editor" style={{ display: text ? undefined : 'none' }} />
      {!p.active && <div className="blank"><span>No file open</span><button className="btn" onClick={command('go-to-file').run}>Go to file<kbd>{keyLabel('Mod+P')}</kbd></button></div>}
      {p.active && !text && <div className="blank">{image ? <img src={image} alt={basename(p.active)} style={{ maxWidth: '90%', maxHeight: '80%' }} /> : <span>{basename(p.active)} isn’t a text file.</span>}</div>}
    </>
  )
}

function Output() {
  const tab = useStore((s) => s.prefs.panelTab)
  const problems = useStore((s) => s.problems)
  const output = useStore((s) => s.output)
  const activity = useStore((s) => s.activity)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [output.length, activity.length, tab])
  const count = (n: number) => (n ? <span className="mut" style={{ fontWeight: 400 }}> {n}</span> : null)
  return (
    <>
      <div className="bar" style={{ borderBottom: 0, height: 32 }}>
        <div className="itabs" style={{ border: 0, padding: '0 4px', height: 32 }}>
          <button aria-pressed={tab === 'problems'} onClick={() => setPrefs({ panelTab: 'problems' })}>Problems{count(problems.length)}</button>
          <button aria-pressed={tab === 'console'} onClick={() => setPrefs({ panelTab: 'console' })}>Console{count(output.length)}</button>
          <button aria-pressed={tab === 'activity'} onClick={() => setPrefs({ panelTab: 'activity' })}>Blocked commands{count(activity.length)}</button>
        </div>
        <span className="grow" />
        {tab !== 'problems' && <button className="menu mut" onClick={() => set(tab === 'console' ? { output: [] } : { activity: [] })}>Clear</button>}
        <button className="icon s" aria-label="Close output" onClick={() => setPrefs({ panel: false })}><X size={13} /></button>
      </div>
      <div className="scroll" style={{ paddingBottom: 6 }}>
        {tab === 'problems' && problems.map((p, n) => <button key={n} className="line" onClick={() => open(p.path, p.line, p.column)}><CircleAlert size={12} color="var(--err)" style={{ alignSelf: 'center' }} /><span className="grow">{p.message}</span><span className="mut">{p.path}:{p.line}</span></button>)}
        {tab === 'console' && output.map((o) => <div key={o.id} className="line mono">{o.text}</div>)}
        {tab === 'activity' && activity.map((a) => <div key={a.id} className="line mono"><span className="grow">{a.command}</span>{a.count > 1 && <span className="mut">×{a.count}</span>}</div>)}
        {(tab === 'problems' ? problems : tab === 'console' ? output : activity).length === 0 && <p className="line mut">{tab === 'problems' ? 'No problems' : tab === 'console' ? 'Nothing logged' : 'Nothing blocked'}</p>}
        <div ref={end} />
      </div>
    </>
  )
}

function Cursor() {
  const { line, column } = useStore((s) => s.cursor)
  return useStore((s) => s.project!.active) ? <span>Ln {line}, Col {column}</span> : null
}

function Status() {
  const problems = useStore((s) => s.problems)
  const status = useStore((s) => s.status)
  const folder = useStore((s) => s.folder)
  const blocked = useStore((s) => s.activity.length)
  const dirty = useStore((s) => dirtyPaths(s.project!).length)
  const show = (panelTab: 'problems' | 'activity') => setPrefs({ panel: true, panelTab })
  return (
    <footer className="status">
      <button className={problems.length ? 'err' : ''} onClick={() => show('problems')}><CircleAlert size={12} />{problems.length ? `${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}` : status === 'loading' ? 'Starting' : 'No problems'}</button>
      {blocked > 0 && <button onClick={() => show('activity')}>{blocked} blocked</button>}
      <span className="grow" />
      {folder && <span title="Saving writes to this folder">{folder.name}</span>}
      <button onClick={command('save-all').run} disabled={!dirty}>{dirty ? `${dirty} not saved` : 'Saved'}</button>
      <Cursor />
    </footer>
  )
}

const Workspace = memo(function Workspace() {
  const prefs = useStore((s) => s.prefs)
  const id = useStore((s) => s.project!.id)
  const work = useRef<HTMLDivElement>(null)
  const library = useStore((s) => s.library !== null)
  const tab = (side: typeof prefs.side, title: string, Icon: typeof Files, id: string) => (
    <button title={`${title}${command(id).keys ? `  ${keyLabel(command(id).keys!)}` : ''}`} aria-label={title} aria-pressed={!library && prefs.sideOpen && prefs.side === side} onClick={command(id).run}><Icon size={18} strokeWidth={1.75} /></button>
  )
  return (
    <>
      <div className="body">
        <nav className="rail" aria-label="Sidebar">
          {tab('files', 'Explorer', Files, 'files')}{tab('search', 'Search', Search, 'search')}<button title={`Library  ${keyLabel('Mod+Shift+L')}`} aria-label="Library" aria-pressed={library} onClick={command('library').run}><LayoutGrid size={18} strokeWidth={1.75} /></button>{tab('commands', 'Commands', SquareTerminal, 'commands')}
          <span className="grow" />
          <button title="Settings" aria-label="Settings" onClick={command('settings').run}><Settings size={18} strokeWidth={1.75} /></button>
        </nav>
        {prefs.sideOpen && <>
          <div className="side" style={{ width: prefs.sideWidth }}><Side key={id} /></div>
          <Drag dir="v" label="Sidebar width" onMove={(e) => setPrefs({ sideWidth: Math.max(180, Math.min(480, e.clientX - 44)) })} />
        </>}
        <div className="work" ref={work}>
          <div className="split">
            {prefs.view !== 'preview' && <div className="pane" style={prefs.view === 'split' ? { flex: 'none', width: `${prefs.codeWidth}%` } : { flex: 1 }}><Code /></div>}
            {prefs.view === 'split' && <Drag dir="v" label="Code width" onMove={(e) => { const r = work.current!.getBoundingClientRect(); setPrefs({ codeWidth: Math.max(20, Math.min(80, ((e.clientX - r.left) / r.width) * 100)) }) }} />}
            {prefs.view !== 'code' && <Preview key={id} />}
          </div>
          {prefs.panel && <>
            <Drag dir="h" label="Output height" onMove={(e) => { const r = work.current!.getBoundingClientRect(); setPrefs({ panelHeight: Math.max(80, Math.min(r.height - 160, r.bottom - e.clientY)) }) }} />
            <div className="out" style={{ height: prefs.panelHeight }}><Output /></div>
          </>}
        </div>
        {prefs.inspector && <Inspector />}
      </div>
      <Status />
    </>
  )
})

function Home() {
  const projects = useStore((s) => s.projects)
  const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) }
  return (
    <main className="home"><div>
      <section>
        <h1>quick-ricer</h1>
        <div className="starts">
          <button className="btn go" onClick={command('new-project').run}>New project</button>
          <button className="btn" onClick={command('open-folder').run}>Open folder</button>
          <button className="btn" onClick={command('open-zip').run}>Open zip</button>
          {!command('open-github').hidden && <button className="btn" onClick={command('open-github').run}>Open from GitHub</button>}
          <button className="btn" onClick={command('open-sample').run}>Open a sample</button>
        </div>
      </section>
      {projects.length > 0 && <section>
        <h2>Projects</h2>
        {projects.map((p) => <div key={p.id} className="rec"><button onClick={() => openProject(p.id)}><span className="grow cut" style={{ fontWeight: 600 }}>{p.name}</span><span className="mut">{Object.keys(p.files).length} {Object.keys(p.files).length === 1 ? 'file' : 'files'}</span><span className="mut" style={{ width: 90, textAlign: 'right' }}>{ago(p.updated)}</span></button><button className="icon" aria-label={`Delete ${p.name}`} title="Delete" onClick={() => deleteProject(p.id)}><Trash2 size={14} /></button></div>)}
      </section>}
      <section><h2>Library</h2><Gallery /></section>
    </div></main>
  )
}

export function App() {
  const ready = useStore((s) => s.ready)
  const id = useStore((s) => s.project?.id)
  const name = useStore((s) => s.project?.name ?? '')
  const prefs = useStore((s) => s.prefs)
  const toasts = useStore((s) => s.toasts)
  const theme = useStore(shownTheme)
  const { dark } = theme
  useEffect(() => {
    boot()
    addEventListener('keydown', onKey)
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dragging') } }
    const out = (e: DragEvent) => { if (!e.relatedTarget) document.body.classList.remove('dragging') }
    const drop = async (e: DragEvent) => {
      document.body.classList.remove('dragging')
      if (e.defaultPrevented) return
      if (!e.dataTransfer?.files.length) return
      e.preventDefault()
      const files = [...e.dataTransfer.files]
      try {
        if (files.length === 1 && /\.zip$/i.test(files[0].name)) { const z = await readZip(files[0]); addProject(z.root || files[0].name.replace(/\.zip$/i, ''), z.files) }
        else if (useStore.getState().project) importFiles(await readList(files), '')
        else addProject(files[0].name.replace(/\.\w+$/, ''), await readList(files))
      } catch (err) { fail(err) }
    }
    addEventListener('dragover', over)
    addEventListener('drop', drop)
    addEventListener('dragleave', out)
    return () => { removeEventListener('keydown', onKey); removeEventListener('dragover', over); removeEventListener('drop', drop); removeEventListener('dragleave', out) }
  }, [])
  useLayoutEffect(() => apply(theme), [theme])
  useEffect(() => { document.documentElement.style.setProperty('--code', `${prefs.fontSize}px`) }, [prefs.fontSize])
  useEffect(() => { document.title = id ? `${name} · quick-ricer` : 'quick-ricer' }, [id, name])
  if (!ready) return null
  return (
    <div className="app">
      <header className="top">
        <div><button className="icon" title="Home" aria-label="Home" onClick={() => { set({ library: null }); closeProject() }}><HomeIcon size={16} strokeWidth={1.9} /></button><MenuBar /></div>
        <div>{id && <input key={id + name} className="name" aria-label="Project name" spellCheck={false} defaultValue={name} onBlur={(e) => { renameProject(e.target.value); if (!e.target.value.trim()) e.target.value = name }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = name; e.currentTarget.blur() } }} />}</div>
        <div>
          {id && <Seg label="Layout" value={prefs.view} onChange={(view) => setPrefs({ view })} options={[['code', <Code2 size={14} />, 'Code'], ['split', <Columns2 size={14} />, 'Code and preview'], ['preview', <Eye size={14} />, 'Preview']]} />}
          {id && <button className="icon" aria-pressed={prefs.inspector} title="Inspector" aria-label="Inspector" onClick={command('inspector').run}><PanelRight size={15} /></button>}
          <button className="icon" title={dark ? 'Light mode' : 'Dark mode'} aria-label={dark ? 'Light mode' : 'Dark mode'} onClick={command('theme').run}>{dark ? <Sun size={15} /> : <Moon size={15} />}</button>
          {id && <button className="btn go" onClick={command('export').run}>Export</button>}
        </div>
      </header>
      {id ? <Workspace /> : <Home />}
      <LibraryPage />
      <Dialogs />
      <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className="toast"><span>{t.text}</span>{t.action && <button onClick={() => { t.action!.run(); set({ toasts: useStore.getState().toasts.filter((x) => x.id !== t.id) }) }}>{t.action.label}</button>}</div>)}</div>
    </div>
  )
}
