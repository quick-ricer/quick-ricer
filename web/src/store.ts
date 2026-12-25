import { create } from 'zustand'
import { DOWNLOADS, type Files } from './engine'
import { turn } from './motion'
import { themeOf } from './themes'
import { drop, loadAll, put, remember, remembered, removeFrom, writeTo } from './disk'

const strip = (glob: Record<string, string>, prefix: string) => Object.fromEntries(Object.entries(glob).map(([k, v]) => [k.replace(prefix, ''), v]))
const SAMPLE_FILES = strip(import.meta.glob<string>('../samples/**/*.qml', { query: '?raw', import: 'default', eager: true }), '../samples/')
export const sample = (name: string): Files => Object.fromEntries(Object.entries(SAMPLE_FILES).filter(([path]) => path.startsWith(name + '/')).map(([path, text]) => [path.slice(name.length + 1), text]))
const LIB_QML = strip(import.meta.glob<string>('../../library/widgets/*/*.qml', { query: '?raw', import: 'default', eager: true }), '../../library/widgets/')
const LIB_META = strip(import.meta.glob<string>('../../library/widgets/*/widget.json', { query: '?raw', import: 'default', eager: true }), '../../library/widgets/')
const LIB_IMG = strip(import.meta.glob<string>('../../library/widgets/*/preview.png', { query: '?url', import: 'default', eager: true }), '../../library/widgets/')

export type Palette = [ground: string, ink: string, accent: string]
export interface Widget { id: string; name: string; description: string; author: string; license: string; entry: string; kind: string; modules: string[]; compositors: string[]; commands: string[]; tags: string[]; palette: Palette; code: string; image: string }
const ORDER = ['bar', 'panel', 'desktop', 'overlay']
export const LIBRARY: Widget[] = Object.entries(LIB_META).map(([path, text]) => {
  const meta = JSON.parse(text)
  return { ...meta, code: LIB_QML[path.replace('widget.json', meta.entry)], image: LIB_IMG[path.replace('widget.json', 'preview.png')] } as Widget
}).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.name.localeCompare(b.name))

export interface Project { id: string; name: string; files: Files; saved: Files; folders: string[]; tabs: string[]; active: string; updated: number }

export interface Wallpaper { id: string; name: string; small: string; url: string; data?: Blob }
const PICTURES = strip(import.meta.glob<string>('../../wallpapers/*.jpg', { query: '?url', import: 'default', eager: true }), '../../wallpapers/')
const SMALL = strip(import.meta.glob<string>('../../wallpapers/small/*.jpg', { query: '?url', import: 'default', eager: true }), '../../wallpapers/small/')
const BUILT_IN: Wallpaper[] = ['dunes', 'harbor', 'paper', 'night', 'moss', 'slate'].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1), url: PICTURES[`${id}.jpg`], small: SMALL[`${id}.jpg`] }))

export const HARDWARE = { hasBattery: true, battery: 68, charging: false, hasSpeakers: true, volume: 45, muted: false, hasPlayer: true, playing: true, title: 'Test track', artist: 'Test artist', workspace: 1, wifi: true, wifiName: 'Test network', bluetooth: true, profile: 1, cpu: 32, memory: 54, trayIcons: true, hasWifi: true, hasBluetooth: true, notifications: 2, sent: 0, notifyTitle: 'Test message', notifyBody: 'This is what a notification looks like.', notifyUrgent: false }
export type Hardware = typeof HARDWARE

export interface Problem { path: string; line: number; column: number; message: string }
/** A number is a scale. The others follow the size of the pane. */
export type Zoom = number | 'fit' | 'width' | 'height'
export interface Toast { id: number; text: string; action?: { label: string; run: () => void } }
export type Dialog = null | { kind: 'export' | 'github' | 'settings' | 'shortcuts' | 'palette' | 'files' | 'themes' | 'about' } | { kind: 'confirm'; title: string; text: string; ok: string; run: () => void }

const PREFS = { system: true, theme: 'light', light: 'light', dark: 'dark', fontSize: 13, wrap: false, autosave: false, view: 'split' as 'code' | 'split' | 'preview', side: 'files' as 'files' | 'search', sideOpen: true, inspector: true, panel: false, panelTab: 'problems' as 'problems' | 'console' | 'commands' | 'activity', scope: 'shell' as 'shell' | 'file', screen: '1280x720', wallpaper: '#5b6b73', picture: 'dunes', behindWidgets: true, sideWidth: 240, codeWidth: 42, panelHeight: 170 }
export type Prefs = typeof PREFS

function startPrefs(): Prefs {
  const prefs = { ...remembered('quick-ricer:prefs', PREFS), ...(innerWidth < 680 ? { sideOpen: false } : {}) }
  // The library and the list of commands used to be in the sidebar.
  if (!['files', 'search'].includes(prefs.side)) prefs.side = 'files'
  // Before there were more themes, 'system' was one of them.
  if ((prefs.theme as string) === 'system') prefs.theme = 'light'
  else if (prefs.theme === 'dark' && prefs.system && !('light' in JSON.parse(localStorage.getItem('quick-ricer:prefs') ?? '{}'))) prefs.system = false
  return prefs
}

interface State {
  ready: boolean
  projects: Project[]
  project: Project | null
  folder: FileSystemDirectoryHandle | null
  selected: string
  cursor: { line: number; column: number }
  pos: number
  prefs: Prefs
  hardware: Hardware
  problems: Problem[]
  output: { id: number; text: string }[]
  activity: { id: number; command: string; count: number }[]
  status: 'loading' | 'running' | 'error'
  zoom: Zoom
  dialog: Dialog
  /** the library page: closed, the list, or one widget */
  library: null | '' | string
  wallpapers: Wallpaper[]
  /** a theme being looked at in the theme list */
  trial: string
  systemDark: boolean
  toasts: Toast[]
}

const media = matchMedia('(prefers-color-scheme: dark)')

export const useStore = create<State>(() => ({
  ready: false,
  projects: [],
  project: null,
  folder: null,
  selected: '',
  cursor: { line: 1, column: 1 },
  pos: 0,
  prefs: startPrefs(),
  hardware: HARDWARE,
  problems: [],
  output: [],
  activity: [],
  status: 'loading',
  zoom: 'fit',
  dialog: null,
  library: null,
  wallpapers: BUILT_IN,
  trial: '',
  systemDark: media.matches,
  toasts: [],
}))

export const get = useStore.getState
export const set = useStore.setState
let serial = 0
export const nextId = () => ++serial

export function setPrefs(change: Partial<Prefs>) {
  const prefs = { ...get().prefs, ...change }
  set({ prefs })
  remember('quick-ricer:prefs', prefs)
}
type Themed = Pick<State, 'prefs' | 'trial' | 'systemDark'>
export const shownTheme = (s: Themed) => themeOf(s.trial || (s.prefs.system ? (s.systemDark ? s.prefs.dark : s.prefs.light) : s.prefs.theme))
/** Remembers the last light and dark theme, so switching between the two brings each back. */
export const setTheme = (id: string) => setPrefs({ theme: id, system: false, [themeOf(id).dark ? 'dark' : 'light']: id })
media.addEventListener('change', () => set({ systemDark: media.matches }))

export const setHardware = (change: Partial<Hardware>) => set({ hardware: { ...get().hardware, ...change } })

export function toast(text: string, action?: Toast['action']) {
  const id = nextId()
  set({ toasts: [...get().toasts.slice(-2), { id, text, action }] })
  setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), action ? 8000 : 3500)
}
export const fail = (error: unknown) => {
  if ((error as Error)?.name !== 'AbortError') toast(error instanceof Error ? error.message : String(error))
}

// ---- wallpapers

const own = ({ id, name, data }: { id: string; name: string; data: Blob }): Wallpaper => {
  const url = URL.createObjectURL(data)
  return { id, name, url, small: url, data }
}
export async function loadWallpapers() {
  const saved = (await loadAll<{ id: string; name: string; data: Blob }>('wallpapers')) ?? []
  set({ wallpapers: [...BUILT_IN, ...saved.map(own)] })
}
/** Qt's picture formats differ from the browser's, so every upload becomes a JPEG no larger than it needs to be. */
export async function addWallpaper(file: File) {
  const picture = await createImageBitmap(file).catch(() => { throw new Error(`${file.name} isn’t a picture this browser can open.`) })
  const scale = Math.min(1, 2560 / Math.max(picture.width, picture.height))
  const canvas = new OffscreenCanvas(Math.round(picture.width * scale), Math.round(picture.height * scale))
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  const entry = { id: `own-${Date.now()}`, name: file.name.replace(/\.\w+$/, ''), data: await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 }) }
  await put(entry, 'wallpapers')
  set({ wallpapers: [...get().wallpapers, own(entry)] })
  setPrefs({ picture: entry.id })
}
export function removeWallpaper(id: string) {
  const gone = get().wallpapers.find((w) => w.id === id)
  if (gone) URL.revokeObjectURL(gone.url)
  drop(id, 'wallpapers')
  set({ wallpapers: get().wallpapers.filter((w) => w.id !== id) })
  if (get().prefs.picture === id) setPrefs({ picture: 'dunes' })
}

// ---- projects

/** The editor holds the newest text for a moment while you type. This hands it over now. */
let flushEditor = () => {}
export const onFlush = (run: () => void) => { flushEditor = run }
export const flush = () => flushEditor()

let timer: ReturnType<typeof setTimeout> | undefined
let waiting: Project | null = null
function store() {
  clearTimeout(timer)
  if (waiting) put(waiting)
  waiting = null
}
addEventListener('pagehide', () => { flush(); store() })
document.addEventListener('visibilitychange', () => { if (document.hidden) { flush(); store() } })
function commit(change: Partial<Project>) {
  const old = get().project
  if (!old) return
  const project = { ...old, ...change, updated: Date.now() }
  set({ project, projects: [project, ...get().projects.filter((p) => p.id !== project.id)] })
  if (waiting && waiting.id !== project.id) store()
  waiting = project
  clearTimeout(timer)
  timer = setTimeout(store, 400)
}

const entryOf = (files: Files) => ['shell.qml', ...Object.keys(files).sort()].find((p) => p in files && p.endsWith('.qml')) ?? Object.keys(files)[0] ?? ''

/** Someone looking through the library is about to open something, so its preview starts downloading once the page is quiet. */
function fetchAhead() {
  if (!import.meta.env.PROD || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
  setTimeout(() => {
    for (const href of DOWNLOADS) document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href }))
  }, 1200)
}

const OPEN = 'quick-ricer:open'
export async function boot() {
  loadWallpapers()
  const projects = ((await loadAll<Project>()) ?? []).sort((a, b) => b.updated - a.updated)
  set({ projects })
  // Reloading the page goes back to what was open. A new visit starts in the library.
  const open = sessionStorage.getItem(OPEN)
  if (projects.some((p) => p.id === open)) openProject(open!)
  else {
    set({ library: '' })
    fetchAhead()
  }
  set({ ready: true })
  useStore.subscribe((s) => sessionStorage.setItem(OPEN, s.project?.id ?? ''))
}

export function openProject(id: string) {
  flush()
  const project = get().projects.find((p) => p.id === id)
  if (project) set({ project, library: null, folder: null, selected: project.active, problems: [], output: [], activity: [], cursor: { line: 1, column: 1 }, pos: 0 })
}
export function closeProject() {
  flush()
  set({ project: null, folder: null })
}

export function addProject(name: string, files: Files, folder: FileSystemDirectoryHandle | null = null) {
  flush()
  const names = new Set(get().projects.map((p) => p.name))
  let unique = name || 'untitled'
  for (let n = 2; names.has(unique); n++) unique = `${name}-${n}`
  const active = entryOf(files)
  const project: Project = { id: crypto.randomUUID?.() ?? String(Date.now()), name: unique, files, saved: files, folders: [], tabs: active ? [active] : [], active, updated: Date.now() }
  const change = () => {
    set({ project, library: null, projects: [project, ...get().projects], folder, selected: active, problems: [], output: [], activity: [] })
    setPrefs({ scope: 'shell.qml' in files ? 'shell' : 'file', side: 'files' })
  }
  if (get().ready) turn(change)
  else change()
  put(project)
}

export const BLANK: Files = {
  'shell.qml': 'import QtQuick\nimport Quickshell\n\nShellRoot {\n    PanelWindow {\n        anchors { top: true; left: true; right: true }\n        implicitHeight: 36\n        color: "#1b2024"\n\n        Text {\n            anchors.centerIn: parent\n            text: "Hello"\n            color: "#e6e3dc"\n            font.pixelSize: 14\n        }\n    }\n}\n',
}

export function deleteProject(id: string) {
  flush()
  const gone = get().projects.find((p) => p.id === id)
  if (!gone) return
  set({ projects: get().projects.filter((p) => p.id !== id), project: get().project?.id === id ? null : get().project })
  drop(id)
  toast(`Deleted ${gone.name}`, { label: 'Undo', run: () => { set({ projects: [gone, ...get().projects] }); put(gone) } })
}
export function renameProject(name: string) {
  const clean = name.trim().replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '')
  if (clean) commit({ name: clean })
}

// ---- files

export const isDirty = (p: Project, path: string) => p.files[path] !== p.saved[path]
export const dirtyPaths = (p: Project) => Object.keys(p.files).filter((path) => isDirty(p, path))

export function setText(path: string, text: string) {
  const p = get().project
  if (!p || p.files[path] === text) return
  commit({ files: { ...p.files, [path]: text }, ...(get().prefs.autosave && !get().folder ? { saved: { ...p.saved, [path]: text } } : {}) })
}

export async function save(paths: string[]) {
  flush()
  const p = get().project
  if (!p) return
  const changed = paths.filter((path) => path in p.files && isDirty(p, path))
  const folder = get().folder
  if (folder) for (const path of changed) await writeTo(folder, path, p.files[path])
  const now = get().project
  if (now?.id !== p.id) return
  const saved = { ...now.saved }
  for (const path of changed) saved[path] = p.files[path]
  commit({ saved })
  toast(changed.length === 0 ? 'Nothing to save' : changed.length === 1 ? `Saved ${changed[0]}` : `Saved ${changed.length} files`)
}

export function open(path: string, line?: number, column = 1) {
  flush()
  const p = get().project
  if (!p || !(path in p.files)) return
  commit({ active: path, tabs: p.tabs.includes(path) ? p.tabs : [...p.tabs, path] })
  set({ selected: path })
  if (get().prefs.view === 'preview' && line) setPrefs({ view: 'split' })
  if (line) setTimeout(() => window.dispatchEvent(new CustomEvent('goto', { detail: { path, line, column } })), 30)
}

export function closeTabs(paths: string[]) {
  flush()
  const p = get().project
  if (!p) return
  const tabs = p.tabs.filter((t) => !paths.includes(t))
  const at = p.tabs.indexOf(p.active)
  const active = tabs.includes(p.active) ? p.active : (p.tabs.slice(at).find((t) => tabs.includes(t)) ?? tabs[tabs.length - 1] ?? '')
  commit({ tabs, active })
  if (active !== p.active) set({ selected: active })
}
export const orderTabs = (tabs: string[]) => commit({ tabs })

const inside = (path: string, folder: string) => path === folder || path.startsWith(folder + '/')
export const exists = (p: Project, path: string) => Object.keys(p.files).some((f) => inside(f, path)) || p.folders.some((f) => inside(f, path))
export const dirname = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')
export const basename = (path: string) => path.slice(path.lastIndexOf('/') + 1)
export const join = (dir: string, name: string) => (dir ? `${dir}/${name}` : name)

export function nameProblem(path: string, from = ''): string {
  const p = get().project
  const parts = path.split('/')
  if (!basename(path).trim() || parts.some((x) => !x.trim())) return 'Enter a name.'
  if (parts.some((x) => x === '.' || x === '..') || /[<>:"|?*\\]/.test(path)) return 'That name has characters files can’t use.'
  if (p && path !== from && exists(p, path)) return `${basename(path)} already exists here.`
  return ''
}

const starter = (path: string) => {
  const name = basename(path)
  return /^[A-Z]\w*\.qml$/.test(name) ? 'import QtQuick\n\nRectangle {\n    id: root\n\n    implicitWidth: 200\n    implicitHeight: 48\n    radius: 12\n    color: "#1b2024"\n}\n' : ''
}

export function createFile(path: string, data: string | Uint8Array = starter(path)) {
  flush()
  const p = get().project
  if (!p) return
  commit({ files: { ...p.files, [path]: data }, active: path, tabs: [...p.tabs.filter((t) => t !== path), path] })
  set({ selected: path })
}
export function createFolder(path: string) {
  const p = get().project
  if (p) commit({ folders: [...p.folders, path] })
  set({ selected: path })
}

export async function move(from: string, to: string) {
  flush()
  const p = get().project
  if (!p || from === to || inside(to, from)) return
  const to_ = (path: string) => (inside(path, from) ? to + path.slice(from.length) : path)
  const map = (files: Files) => Object.fromEntries(Object.entries(files).map(([path, d]) => [to_(path), d]))
  const folder = get().folder
  if (folder) {
    for (const path of Object.keys(p.saved).filter((x) => inside(x, from))) await writeTo(folder, to_(path), p.saved[path])
    if (Object.keys(p.saved).some((x) => inside(x, from))) await removeFrom(folder, from)
  }
  commit({ files: map(p.files), saved: map(p.saved), folders: p.folders.map(to_), tabs: p.tabs.map(to_), active: to_(p.active) })
  set({ selected: to })
}

export function duplicate(path: string) {
  flush()
  const p = get().project
  if (!p || !(path in p.files)) return
  const [, stem, ext] = /^(.*?)(\.[^./]*)?$/.exec(path)!
  let copy = `${stem}Copy${ext ?? ''}`
  for (let n = 2; exists(p, copy); n++) copy = `${stem}Copy${n}${ext ?? ''}`
  createFile(copy, p.files[path])
}

export function remove(path: string) {
  flush()
  const p = get().project
  if (!p) return
  const folder = get().folder
  const go = async () => {
    const before = get().project!
    if (folder && Object.keys(before.saved).some((f) => inside(f, path))) await removeFrom(folder, path)
    const keep = (files: Files) => Object.fromEntries(Object.entries(files).filter(([f]) => !inside(f, path)))
    const gone = Object.keys(before.files).filter((f) => inside(f, path))
    closeTabs(gone)
    const now = get().project!
    commit({ files: keep(now.files), saved: keep(now.saved), folders: now.folders.filter((f) => !inside(f, path)) })
    set({ selected: '' })
    toast(`Deleted ${basename(path)}`, {
      label: 'Undo',
      run: () => {
        const cur = get().project
        if (cur?.id !== before.id) return
        const back = (all: Files) => Object.fromEntries(Object.entries(all).filter(([f]) => inside(f, path)))
        commit({ files: { ...back(before.files), ...cur.files }, saved: folder ? cur.saved : { ...back(before.saved), ...cur.saved }, folders: [...new Set([...cur.folders, ...before.folders.filter((f) => inside(f, path))])], tabs: before.tabs.filter((t) => t in before.files), active: before.active })
      },
    })
  }
  if (folder) set({ dialog: { kind: 'confirm', title: `Delete ${basename(path)}?`, text: 'It will also be deleted from the folder on your computer.', ok: 'Delete', run: () => go().catch(fail) } })
  else go().catch(fail)
}

export function importFiles(files: Files, into: string) {
  flush()
  const p = get().project
  if (!p) return
  const added = Object.fromEntries(Object.entries(files).map(([path, d]) => [join(into, path), d]))
  const clash = Object.keys(added).filter((path) => path in p.files)
  const go = () => {
    commit({ files: { ...get().project!.files, ...added } })
    const first = Object.keys(added)[0]
    if (typeof added[first] === 'string') open(first)
    toast(Object.keys(added).length === 1 ? `Added ${first}` : `Added ${Object.keys(added).length} files`)
    window.dispatchEvent(new CustomEvent('reset-editors', { detail: clash }))
  }
  if (clash.length) set({ dialog: { kind: 'confirm', title: clash.length === 1 ? `Replace ${clash[0]}?` : `Replace ${clash.length} files?`, text: 'The project already has files with these names.', ok: 'Replace', run: go } })
  else go()
}

/** The widget's code with other default colors. */
export const paint = (code: string, palette: Palette) => ['ground', 'ink', 'accent'].reduce((text, name, n) => text.replace(new RegExp(`(property color ${name}: ")[^"]*`), `$1${palette[n]}`), code)

export const addWidget = (widget: Widget, palette?: Palette) => { turn(() => add(widget, palette)) }
function add(widget: Widget, palette?: Palette) {
  const code = palette ? paint(widget.code, palette) : widget.code
  const p = get().project
  set({ library: null })
  if (!p) return addProject(widget.id, { [widget.entry]: code })
  const path = join('widgets', widget.entry)
  if (path in p.files) {
    open(path)
    toast(`${widget.name} is already in this project`)
  } else {
    createFile(path, code)
    toast(`Added ${path}`)
  }
  setPrefs({ scope: 'file' })
}
