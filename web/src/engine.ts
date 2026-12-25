import { QmlViewer, transformQmlImports } from 'qmlbox'
import { forPreview } from './qml'

export type Files = Record<string, string | Uint8Array>
export type Config = Record<string, string | number | boolean>

export type EngineEvent =
  | { kind: 'progress'; percent: number }
  | { kind: 'loaded'; width: number; height: number }
  | { kind: 'failed' }
  | { kind: 'problem'; path: string; line: number; column: number; message: string }
  | { kind: 'console'; message: string }
  | { kind: 'command'; command: string }
  | { kind: 'set'; key: string; value: number | boolean }
  | { kind: 'touched' }
  | { kind: 'shot'; png: Uint8Array | null }

const RUNTIME = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['../../runtime/**/*.qml', '../../runtime/**/qmldir'], { query: '?raw', import: 'default', eager: true })).map(([k, v]) => [k.replace('../../runtime/', ''), v]),
)

// Resolved from this script, so the app works from any folder it is hosted in.
const here = import.meta.url
const WASM = new URL('../qml-runtime/', here).href
/** The large files behind the preview, for fetching them ahead of time. */
export const DOWNLOADS = ['qtloader.js', 'qml_engine.js', 'qml_engine.wasm'].map((file) => WASM + file)

const BINARY = import.meta.glob<string>('../../runtime/**/*.{otf,png}', { query: '?url', import: 'default', eager: true })
let binaries: Promise<Files> | undefined
const loadBinaries = () =>
  (binaries ??= (Promise.all(
    Object.entries(BINARY).map(async ([path, url]) => [path.replace('../../runtime/', ''), new Uint8Array(await (await fetch(url)).arrayBuffer())] as const),
  ).then(Object.fromEntries, () => ({}) as Files)) as Promise<Files>)

const isSingleton = (text: unknown) => typeof text === 'string' && /^\s*pragma\s+Singleton/m.test(text)

/** Quickshell writes these for you. Plain Qt needs them for `import qs.folder` and singletons. */
function qmldirs(files: Files): Files {
  const folders = new Map<string, string[]>()
  for (const path of Object.keys(files)) {
    const cut = path.lastIndexOf('/')
    const name = path.slice(cut + 1)
    if (!/^[A-Z]\w*\.qml$/.test(name)) continue
    const dir = cut < 0 ? '' : path.slice(0, cut)
    folders.set(dir, [...(folders.get(dir) ?? []), `${isSingleton(files[path]) ? 'singleton ' : ''}${name.slice(0, -4)} 1.0 ${name}`])
  }
  return Object.fromEntries([...folders].map(([dir, rows]) => [`${dir ? dir + '/' : ''}qmldir`, `module qs${dir ? '.' + dir.replaceAll('/', '.') : ''}\n${rows.join('\n')}\n`]))
}

/** The parts of the Qt runtime that are used directly. */
interface Runtime {
  FS: {
    readdir(path: string): string[]
    stat(path: string): { mode: number }
    isDir(mode: number): boolean
    readFile(path: string): Uint8Array
    writeFile(path: string, data: string | Uint8Array): void
    mkdirTree(path: string): void
    unlink(path: string): void
    rename(from: string, to: string): void
  }
  loadMainQml(path: string, importDirectory: string): string
  clearWorkspace(): boolean
  updateSddmConfig(json: string): void
}

const ROOT = '/rt'
const PROJECT = '/project'

function put(FS: Runtime['FS'], path: string, data: string | Uint8Array) {
  FS.mkdirTree(path.slice(0, path.lastIndexOf('/')))
  FS.writeFile(path, data)
}

/**
 * One Qt instance that stays alive while files change.
 *
 * Qt caches compiled files by address, and can hold on to an old one while anything still uses it.
 * The stand-ins never change, so they stay at one address and are compiled once. The project's folder
 * is renamed for every load, which gives its files new addresses while only the changed ones are written.
 */
export class Engine {
  private viewer: QmlViewer
  private runtime: Runtime | null = null
  private written = new Map<string, string | Uint8Array>()
  private version = 0
  private generation = 0
  private picture = ''
  private pictures = 0
  private seen = new Set<string>()
  private loading: Promise<void> = Promise.resolve()
  private finish = () => {}

  constructor(
    private container: HTMLElement,
    private emit: (event: EngineEvent) => void,
    options: { wasm?: string } = {},
  ) {
    this.viewer = new QmlViewer({
      container,
      wasmBaseUrl: options.wasm ?? WASM,
      scaleMode: 'none',
      onProgress: (percent) => emit({ kind: 'progress', percent }),
      onError: (message) => this.report(message),
    })
  }

  setConfig(config: Config) {
    this.runtime?.updateSddmConfig(this.context(config))
  }

  private context(config: Config): string {
    return JSON.stringify({ isSddmTheme: false, scaleMode: 'none', config: { ...config, root: `file://${this.root}/` } })
  }

  private starting: Promise<void> | undefined
  private start() {
    return (this.starting ??= (async () => {
      const doc = this.container.ownerDocument
      const before = doc.activeElement as HTMLElement | null
      const test = doc.createElement('canvas')
      if (!test.getContext('webgl2') && !test.getContext('webgl')) throw new Error('It needs WebGL, which is turned off in this browser.')
      const [binary] = await Promise.all([loadBinaries(), this.viewer.renderThemeFiles({ 'Empty.qml': 'import QtQuick\nItem {}\n' }, { entryFile: 'Empty.qml' })])
      const runtime = (this.viewer as unknown as { runtime: Runtime }).runtime
      const { FS } = runtime
      // Keep the runtime's own replacements for modules Qt for WebAssembly doesn't ship.
      const theme = `/workspace/${FS.readdir('/workspace').find((n) => n.startsWith('theme-'))}`
      const shims: Files = {}
      const copy = (dir: string) => {
        for (const name of FS.readdir(theme + dir)) {
          const path = `${dir}/${name}`
          if (name[0] === '.' || path === '/org' || path === '/SddmComponents' || path === '/Empty.qml') continue
          if (FS.isDir(FS.stat(theme + path).mode)) copy(path)
          else shims[path.slice(1)] = FS.readFile(theme + path)
        }
      }
      copy('')
      const root = this.root
      for (const [path, data] of Object.entries({ ...shims, ...RUNTIME, ...binary })) {
        put(FS, `${ROOT}/${path}`, data)
        // Next to the project, each module is only a list that points at the one copy above.
        if (!path.endsWith('/qmldir')) continue
        const dir = path.slice(0, -6)
        const up = '../'.repeat(path.split('/').length + 1)
        const list = (typeof data === 'string' ? data : new TextDecoder().decode(data)).replace(/^(\s*(?:(?:singleton|internal)\s+)?[A-Z]\w*\s+(?:[\d.]+\s+)?)([\w./-]+\.(?:qml|js))\s*$/gm, `$1${up}rt/${dir}$2`)
        put(FS, `${root}/${path}`, list)
      }
      this.listen()
      this.runtime = runtime
      // Qt takes the keyboard when it starts. Give it back to whatever had it.
      if (before && before !== doc.activeElement && this.container.contains(doc.activeElement)) before === doc.body ? (doc.activeElement as HTMLElement).blur() : before.focus()
    })())
  }

  private get root() {
    return `${PROJECT}/${this.version}`
  }

  /** Stores the picture behind the shell. Returns the value for `picture` in the config. */
  async setPicture(data: Uint8Array | null): Promise<string> {
    await this.start()
    if (!this.runtime || !data) return ''
    const { FS } = this.runtime
    if (this.picture) FS.unlink(`${ROOT}/${this.picture}`)
    // A new name each time, or Qt would show the old picture from its cache.
    this.picture = `picture-${++this.pictures}.${data[0] === 0x89 ? 'png' : 'jpg'}`
    put(FS, `${ROOT}/${this.picture}`, data)
    return this.picture
  }

  /** Loads the project. Only the newest call reports results. */
  async render(files: Files, config: Config): Promise<void> {
    const mine = ++this.generation
    await this.start()
    // One load at a time. Of the ones that arrive meanwhile, only the newest runs.
    await this.loading
    const runtime = this.runtime
    if (mine !== this.generation || !runtime) return
    this.loading = new Promise((done) => {
      this.finish = done
      setTimeout(done, 1500)
    })
    const { FS } = runtime
    // The old scene goes first, or it would react to the new entry before anything is loaded.
    runtime.clearWorkspace()
    const before = this.root
    this.version++
    FS.rename(before, this.root)
    const all = { ...qmldirs(files), ...files }
    for (const path of this.written.keys()) {
      if (path in all) continue
      FS.unlink(`${this.root}/qs/${path}`)
      this.written.delete(path)
    }
    for (const [path, data] of Object.entries(all)) {
      if (this.written.get(path) === data) continue
      put(FS, `${this.root}/qs/${path}`, typeof data === 'string' && path.endsWith('.qml') ? transformQmlImports(forPreview(data), 'auto') : data)
      this.written.set(path, data)
    }
    this.seen.clear()
    runtime.updateSddmConfig(this.context(config))
    const error = runtime.loadMainQml(`${ROOT}/Host.qml`, this.root)
    if (error) {
      this.report(error)
      this.finish()
    }
  }

  private paused = false
  private parked = new Map<number, FrameRequestCallback>()
  private ask: ((run: FrameRequestCallback) => number) | undefined
  /** Stops drawing while nobody can see the preview. The last picture stays, and the QML keeps its state. */
  pause(on: boolean) {
    this.paused = on
    if (on) return
    const waiting = [...this.parked.values()]
    this.parked.clear()
    for (const run of waiting) this.ask?.(run)
  }

  destroy() {
    this.generation++
    this.runtime = null
    this.viewer.destroy()
  }

  /** Qt logs through the frame's console, so that is where the stand-ins' messages arrive. */
  private listen() {
    const win = this.container.querySelector('iframe')?.contentWindow as (Window & typeof globalThis) | null | undefined
    if (!win) return
    const cancel = win.cancelAnimationFrame.bind(win)
    this.ask = win.requestAnimationFrame.bind(win)
    let last = 0
    win.requestAnimationFrame = (run) => {
      if (!this.paused) return this.ask!(run)
      this.parked.set(--last, run)
      return last
    }
    win.cancelAnimationFrame = (id) => { if (!this.parked.delete(id)) cancel(id) }
    win.addEventListener('pointerdown', () => this.emit({ kind: 'touched' }), true)
    // Shortcuts keep working after a click inside the preview.
    win.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.ctrlKey || e.metaKey || e.altKey) this.container.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, bubbles: true }))
    })
    for (const level of ['log', 'info', 'debug', 'warn', 'error'] as const) {
      const original = win.console[level].bind(win.console)
      win.console[level] = (...args: unknown[]) => {
        const text = args.map(String).join(' ')
        const mine = /qr:(\[.*\])/.exec(text)
        if (mine) this.message(JSON.parse(mine[1]))
        else if (/^(qml|js): /.test(text)) this.emit({ kind: 'console', message: text.replace(/^(qml|js): /, '').trim() })
        else if (!/GL Driver|^\s*$/.test(text)) original(...args)
      }
    }
  }

  private message([kind, value]: [string, any]) {
    if (kind === 'loaded' || kind === 'failed') this.finish()
    if (kind === 'loaded') this.emit({ kind, width: value[0], height: value[1] })
    else if (kind === 'failed') this.emit({ kind })
    else if (kind === 'command') this.emit({ kind, command: value.join(' ') })
    else if (kind === 'set') this.emit({ kind, key: value[0], value: value[1] })
    else if (kind === 'shot') {
      let png: Uint8Array | null = null
      try {
        png = this.runtime!.FS.readFile('/shot.png')
      } catch {}
      this.emit({ kind, png: png && new Uint8Array(png) })
    }
  }

  private report(message: string) {
    for (const row of message.split('\n')) {
      const m = /^(?:file:\/\/)?\/(?:rt|project\/\d+)\/(.+?\.qml|.+?\.js):(\d+)(?::(\d+))?:?\s*(.*)$/.exec(row.trim())
      if (!m) {
        if (row.trim() && !/^\s*(import|})/.test(row)) this.emit({ kind: 'console', message: row.trim() })
        continue
      }
      if (this.seen.has(m[0])) continue
      this.seen.add(m[0])
      // Problems inside the stand-ins are ours, not the user's.
      if (!m[1].startsWith('qs/')) console.warn('runtime:', m[1], m[2], m[4])
      else this.emit({ kind: 'problem', path: m[1].slice(3), line: +m[2], column: +(m[3] ?? 1), message: m[4].replaceAll(/file:\/\/\/(rt|project\/\d+)\/(qs\/)?/g, '') })
    }
  }
}
