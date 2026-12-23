import { fromGitHubRepo } from 'qmlbox'
import { canUseFolders, clean, decode, download, readDir, readList, readZip, unwrap, zip } from './disk'
import { editors } from './editor'
import type { Files } from './engine'
import { turn } from './motion'
import { addProject, addWallpaper, basename, BLANK, closeProject, closeTabs, dirtyPaths, fail, flush, get, HARDWARE, importFiles, sample, save, set, setPrefs, setTheme, shownTheme, dirname, toast } from './store'

export interface Command { id: string; title: string; keys?: string; run: () => void; off?: () => boolean; hidden?: boolean }

const noProject = () => !get().project
const noFile = () => !get().project?.active
const embedded = Boolean((window as any).claude)

export function pick(options: { accept?: string; multiple?: boolean; folder?: boolean }): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    if (options.accept) input.accept = options.accept
    input.multiple = options.multiple ?? false
    if (options.folder) input.webkitdirectory = true
    input.onchange = () => resolve([...(input.files ?? [])])
    input.oncancel = () => resolve([])
    input.click()
  })
}

async function openFolder() {
  if (canUseFolders()) {
    const dir: FileSystemDirectoryHandle = await (window as any).showDirectoryPicker({ mode: 'readwrite' })
    addProject(dir.name, clean(await readDir(dir)), dir)
    return
  }
  const list = await pick({ folder: true })
  if (!list.length) return
  const { files, root } = unwrap(await readList(list))
  addProject(root || 'config', files)
}

async function openZip() {
  const [file] = await pick({ accept: '.zip,application/zip' })
  if (!file) return
  const { files, root } = await readZip(file)
  addProject(root || file.name.replace(/\.zip$/i, ''), files)
}

export async function openGitHub(url: string) {
  const raw = await fromGitHubRepo(url)
  const files = clean(Object.fromEntries(Object.entries(raw).map(([p, d]) => [p, decode(p, d)])) as Files)
  addProject(/github\.com\/[^/]+\/([^/#?]+)/.exec(url)?.[1].replace(/\.git$/, '') ?? 'config', files)
}

export async function exportProject(name: string) {
  const p = get().project
  if (!p) return
  await download(`${name}.zip`, zip(name, p.files), 'application/zip')
  toast(`Exported ${name}.zip`)
}
export async function exportFile(path: string) {
  const p = get().project
  if (!p || !(path in p.files)) return
  await download(basename(path), p.files[path], 'text/plain')
  toast(`Exported ${basename(path)}`)
}

/** The preview answers with an event once the picture is ready. */
export const takeShot = () => new Promise<Uint8Array>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('The preview didn’t return a picture. Check it for errors and try again.')), 5000)
  window.addEventListener('shot', (e) => { clearTimeout(timer); const png = (e as CustomEvent).detail; png ? resolve(png) : reject(new Error('Couldn’t make a picture of the preview.')) }, { once: true })
  window.dispatchEvent(new CustomEvent('take-shot'))
})
export async function exportImage(name: string) {
  await download(`${name}.png`, await takeShot(), 'image/png')
  toast(`Exported ${name}.png`)
}

const side = (tab: 'files' | 'search') => () => {
  const shown = get().prefs.sideOpen && get().prefs.side === tab && get().library === null
  const change = () => { set({ library: null }); setPrefs({ side: tab, sideOpen: !shown }) }
  if (get().library === null) change()
  else turn(change)
}
const startNew = (kind: 'file' | 'folder') => () => {
  setPrefs({ side: 'files', sideOpen: true })
  const p = get().project!
  const sel = get().selected
  const into = sel && !(sel in p.files) ? sel : dirname(sel)
  setTimeout(() => window.dispatchEvent(new CustomEvent('explorer', { detail: { kind, into } })), 20)
}

export const COMMANDS: Command[] = [
  { id: 'new-project', title: 'New project', run: () => addProject('untitled', BLANK) },
  { id: 'open-folder', title: 'Open folder…', run: () => openFolder().catch(fail) },
  { id: 'open-zip', title: 'Open zip…', run: () => openZip().catch(fail) },
  { id: 'open-github', title: 'Open from GitHub…', hidden: embedded, run: () => set({ dialog: { kind: 'github' } }) },
  { id: 'open-sample', title: 'Open the Dunes sample', run: () => addProject('dunes-shell', sample('dunes-shell')) },
  { id: 'open-dusk', title: 'Open the Dusk sample', run: () => addProject('dusk-shell', sample('dusk-shell')) },
  { id: 'close-project', title: 'Close project', off: noProject, run: () => turn(closeProject) },
  { id: 'new-file', title: 'New file', keys: 'Alt+N', off: noProject, run: startNew('file') },
  { id: 'new-folder', title: 'New folder', keys: 'Alt+Shift+N', off: noProject, run: startNew('folder') },
  { id: 'add-files', title: 'Add files…', off: noProject, run: () => pick({ multiple: true }).then(async (l) => { if (l.length) importFiles(await readList(l), get().selected in (get().project?.files ?? {}) ? dirname(get().selected) : get().selected) }).catch(fail) },
  { id: 'save', title: 'Save', keys: 'Mod+S', off: noFile, run: () => save([get().project!.active]).catch(fail) },
  { id: 'save-all', title: 'Save all', keys: 'Mod+Shift+S', off: noProject, run: () => save(dirtyPaths(get().project!)).catch(fail) },
  { id: 'revert', title: 'Revert file', off: () => noFile() || !(get().project!.active in get().project!.saved) || !dirtyPaths(get().project!).includes(get().project!.active), run: () => { const p = get().project!; const now = String(p.files[p.active]); editors.replace(p.active, 0, now.length, String(p.saved[p.active])) } },
  { id: 'export', title: 'Export…', keys: 'Mod+E', off: noProject, run: () => set({ dialog: { kind: 'export' } }) },
  { id: 'close-tab', title: 'Close tab', keys: 'Alt+W', off: noFile, run: () => closeTabs([get().project!.active]) },
  { id: 'close-tabs', title: 'Close all tabs', off: noFile, run: () => closeTabs(get().project!.tabs) },
  { id: 'undo', title: 'Undo', keys: 'Mod+Z', off: noFile, run: () => editors.undo() },
  { id: 'redo', title: 'Redo', keys: 'Mod+Shift+Z', off: noFile, run: () => editors.redo() },
  { id: 'find', title: 'Find in file', keys: 'Mod+F', off: noFile, run: () => { if (get().prefs.view === 'preview') setPrefs({ view: 'split' }); setTimeout(() => editors.find(), 20) } },
  { id: 'search', title: 'Search in project', keys: 'Mod+Shift+F', off: noProject, run: side('search') },
  { id: 'files', title: 'Explorer', keys: 'Mod+Shift+E', off: noProject, run: side('files') },
  { id: 'library', title: 'Library', keys: 'Mod+Shift+L', run: () => turn(() => set({ library: get().library === null ? '' : null })) },
  { id: 'commands', title: 'Commands this config runs', off: noProject, run: () => {
    const { panel, panelTab } = get().prefs, away = get().library !== null
    const change = () => { set({ library: null }); setPrefs({ panel: away || !panel || panelTab !== 'commands', panelTab: 'commands' }) }
    if (away) turn(change)
    else change()
  } },
  { id: 'sidebar', title: 'Toggle sidebar', keys: 'Mod+B', off: noProject, run: () => setPrefs({ sideOpen: !get().prefs.sideOpen }) },
  { id: 'inspector', title: 'Toggle inspector', keys: 'Mod+Alt+B', off: noProject, run: () => setPrefs({ inspector: !get().prefs.inspector }) },
  { id: 'panel', title: 'Toggle output', keys: 'Mod+J', off: noProject, run: () => setPrefs({ panel: !get().prefs.panel }) },
  { id: 'view-code', title: 'Show code only', keys: 'Alt+1', off: noProject, run: () => setPrefs({ view: 'code' }) },
  { id: 'view-split', title: 'Show code and preview', keys: 'Alt+2', off: noProject, run: () => setPrefs({ view: 'split' }) },
  { id: 'view-preview', title: 'Show preview only', keys: 'Alt+3', off: noProject, run: () => setPrefs({ view: 'preview' }) },
  { id: 'reload', title: 'Reload preview', keys: 'Mod+Enter', off: noProject, run: () => window.dispatchEvent(new CustomEvent('reload-preview')) },
  { id: 'wallpaper', title: 'Add a wallpaper…', run: () => pick({ accept: 'image/*' }).then(([f]) => f && addWallpaper(f)).catch(fail) },
  { id: 'zoom-in', title: 'Zoom in', keys: 'Alt+=', off: noProject, run: () => window.dispatchEvent(new CustomEvent('zoom-by', { detail: 1 })) },
  { id: 'zoom-out', title: 'Zoom out', keys: 'Alt+-', off: noProject, run: () => window.dispatchEvent(new CustomEvent('zoom-by', { detail: -1 })) },
  { id: 'zoom-fit', title: 'Zoom to fit', keys: 'Alt+0', off: noProject, run: () => set({ zoom: 'fit' }) },
  { id: 'zoom-width', title: 'Zoom to fit the width', keys: 'Alt+9', off: noProject, run: () => set({ zoom: 'width' }) },
  { id: 'zoom-height', title: 'Zoom to fit the height', keys: 'Alt+8', off: noProject, run: () => set({ zoom: 'height' }) },
  { id: 'zoom-100', title: 'Zoom to 100%', keys: 'Alt+7', off: noProject, run: () => set({ zoom: 1 }) },
  { id: 'reset-hardware', title: 'Reset fake hardware', run: () => set({ hardware: { ...HARDWARE, sent: get().hardware.sent } }) },
  { id: 'theme', title: 'Switch light and dark', run: () => { const p = get().prefs; setTheme(shownTheme(get()).dark ? p.light : p.dark) } },
  { id: 'themes', title: 'Theme…', run: () => set({ dialog: { kind: 'themes' } }) },
  { id: 'settings', title: 'Settings', keys: 'Mod+,', run: () => set({ dialog: { kind: 'settings' } }) },
  { id: 'shortcuts', title: 'Keyboard shortcuts', run: () => set({ dialog: { kind: 'shortcuts' } }) },
  { id: 'about', title: 'About quick-ricer', run: () => set({ dialog: { kind: 'about' } }) },
  { id: 'go-to-file', title: 'Go to file…', keys: 'Mod+P', off: noProject, run: () => set({ dialog: { kind: 'files' } }) },
  { id: 'palette', title: 'Command palette', keys: 'Mod+K', run: () => set({ dialog: { kind: 'palette' } }) },
]
// Everything a command reads should include what was typed a moment ago.
for (const c of COMMANDS) {
  const { run } = c
  c.run = () => { flush(); run() }
}
export const command = (id: string) => COMMANDS.find((c) => c.id === id)!

const mac = /Mac|iP(hone|ad)/.test(navigator.platform)
export const keyLabel = (keys: string) => (mac ? keys.replace('Mod', '⌘').replace('Shift', '⇧').replace('Alt', '⌥').replaceAll('+', '') : keys.replace('Mod', 'Ctrl'))

export function onKey(e: KeyboardEvent) {
  const mod = mac ? e.metaKey : e.ctrlKey
  const key = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.code === 'Comma' ? ',' : e.key
  const combo = [mod && 'Mod', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+')
  const found = COMMANDS.find((c) => c.keys && c.keys.split('+').sort().join() === combo.split('+').sort().join() && !c.hidden)
  if (!found) return
  const typing = (e.target as HTMLElement).closest?.('input, textarea, .cm-editor')
  if (typing && ['undo', 'redo'].includes(found.id)) return
  if (get().dialog && !['palette', 'go-to-file'].includes(found.id)) return
  e.preventDefault()
  flush()
  if (!found.off?.()) found.run()
}
