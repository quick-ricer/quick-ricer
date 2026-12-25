import * as vscode from 'vscode'
import { openLibrary } from './library'
import type { Data, Problem, ToExtension, ToPage } from './protocol'

const TEXT = /\.(qml|js|mjs|json|conf|txt)$|(^|\/)qmldir$/i
const KINDS = '**/{*.qml,*.js,*.mjs,*.json,*.png,*.jpg,*.jpeg,*.webp,*.gif,*.svg,*.ttf,*.otf,qmldir}'
const BIGGEST = 8 * 1024 * 1024
const TOTAL = 64 * 1024 * 1024

const settings = () => vscode.workspace.getConfiguration('quickRicer')
const isQml = (uri: vscode.Uri) => uri.path.endsWith('.qml')

/** The folder Quickshell would load: the nearest one above the file with a shell.qml in it. */
async function rootOf(file: vscode.Uri): Promise<vscode.Uri> {
  const own = vscode.Uri.joinPath(file, '..')
  const top = vscode.workspace.getWorkspaceFolder(file)?.uri
  for (let dir = own; ; dir = vscode.Uri.joinPath(dir, '..')) {
    try {
      await vscode.workspace.fs.stat(vscode.Uri.joinPath(dir, 'shell.qml'))
      return dir
    } catch {}
    if (!top || dir.path === top.path || dir.path === '/') return own
  }
}

class Preview {
  static current: Preview | undefined

  private root: vscode.Uri | undefined
  private entry = ''
  private ready = false
  private listeners: vscode.Disposable[] = []
  private watcher: vscode.Disposable | undefined
  private timers = new Map<string, NodeJS.Timeout>()

  static async show(context: vscode.ExtensionContext, log: vscode.OutputChannel, problems: vscode.DiagnosticCollection, file: vscode.Uri) {
    const now = (Preview.current ??= new Preview(context, log, problems))
    now.panel.reveal(undefined, true)
    await now.open(file)
  }

  private constructor(
    private context: vscode.ExtensionContext,
    private log: vscode.OutputChannel,
    private problems: vscode.DiagnosticCollection,
    readonly panel = vscode.window.createWebviewPanel('quickRicer.preview', 'Preview', { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, {
      enableScripts: true,
      // Qt stays loaded while the tab is hidden, so coming back is instant. It stops drawing by itself.
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview')],
    }),
  ) {
    panel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'icon.png')
    panel.webview.html = page(panel.webview, vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview'))
    vscode.commands.executeCommand('setContext', 'quickRicer.open', true)
    this.listeners.push(
      panel.webview.onDidReceiveMessage((m: ToExtension) => this.receive(m)),
      panel.onDidDispose(() => this.dispose()),
      vscode.window.onDidChangeActiveTextEditor((e) => e && isQml(e.document.uri) && this.open(e.document.uri)),
      vscode.workspace.onDidChangeTextDocument((e) => e.contentChanges.length && this.later(e.document.uri, () => e.document.getText())),
      vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration('quickRicer.wallpaper') && this.post({ type: 'wallpaper', color: settings().get('wallpaper', '#5b6b73') })),
    )
  }

  post(message: ToPage) {
    if (this.ready) this.panel.webview.postMessage(message)
  }

  private path(uri: vscode.Uri): string | null {
    const base = this.root && this.root.path.replace(/\/?$/, '/')
    return base && uri.scheme === this.root!.scheme && uri.path.startsWith(base) ? uri.path.slice(base.length) : null
  }

  private async open(file: vscode.Uri) {
    const root = await rootOf(file)
    const same = this.root?.toString() === root.toString()
    this.root = root
    this.entry = this.path(file) ?? ''
    if (same) return this.post({ type: 'entry', path: this.entry })
    this.watch(root)
    await this.send()
  }

  /** Sends the whole project. After this only changed files are sent. */
  private async send() {
    const root = this.root
    if (!root || !this.ready) return
    const found = await vscode.workspace.findFiles(new vscode.RelativePattern(root, KINDS), new vscode.RelativePattern(root, settings().get('ignore', '')), 3000)
    const files: Record<string, Data> = {}
    let total = 0
    let skipped = 0
    await Promise.all(found.map(async (uri) => {
      const path = this.path(uri)
      const data = path && (await this.read(uri))
      if (!path || data === null) return
      if (total + data.length > TOTAL) return void skipped++
      total += data.length
      files[path] = data
    }))
    if (root !== this.root) return
    if (skipped) this.log.appendLine(`Left out ${skipped} files because the project is larger than 64 MB.`)
    const name = root.path.split('/').filter(Boolean).pop() ?? 'preview'
    this.panel.title = `Preview ${name}`
    this.problems.clear()
    this.post({ type: 'open', name, files, entry: this.entry, wallpaper: settings().get('wallpaper', '#5b6b73'), picture: await this.own() })
  }

  /** The person's own wallpaper, remembered by where it is. */
  private async own(): Promise<Uint8Array | null> {
    const saved = this.context.globalState.get<string>('wallpaper')
    if (!saved) return null
    try {
      return new Uint8Array(await vscode.workspace.fs.readFile(vscode.Uri.parse(saved)))
    } catch {
      return null
    }
  }

  async choose() {
    const [uri] = (await vscode.window.showOpenDialog({ title: 'Choose a wallpaper', openLabel: 'Use', filters: { Pictures: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'bmp'] } })) ?? []
    if (!uri) return
    await this.context.globalState.update('wallpaper', uri.toString())
    this.post({ type: 'own', data: await this.own() })
  }

  private async read(uri: vscode.Uri): Promise<Data | null> {
    const doc = vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString())
    if (doc) return doc.getText()
    try {
      const bytes = await vscode.workspace.fs.readFile(uri)
      if (bytes.length > BIGGEST) return null
      return TEXT.test(uri.path) ? new TextDecoder().decode(bytes) : new Uint8Array(bytes)
    } catch {
      return null
    }
  }

  private watch(root: vscode.Uri) {
    this.watcher?.dispose()
    const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, KINDS))
    const changed = (uri: vscode.Uri) => {
      if (!/\/(node_modules|\.git)\//.test(uri.path)) this.later(uri, () => this.read(uri))
    }
    w.onDidCreate(changed)
    w.onDidChange(changed)
    w.onDidDelete((uri) => this.later(uri, () => null))
    this.watcher = w
  }

  /** One update per file once the changes stop for a moment. */
  private later(uri: vscode.Uri, read: () => Data | null | Promise<Data | null>) {
    const path = this.path(uri)
    if (!path) return
    clearTimeout(this.timers.get(path))
    this.timers.set(path, setTimeout(async () => {
      this.timers.delete(path)
      this.post({ type: 'change', path, data: await read() })
    }, settings().get('reloadDelay', 150)))
  }

  private receive(m: ToExtension) {
    if (m.type === 'ready') {
      this.ready = true
      this.send()
    } else if (m.type === 'problems') this.show(m.list)
    else if (m.type === 'console') this.log.appendLine(m.text)
    else if (m.type === 'command') this.log.appendLine(`Blocked command: ${m.text}`)
    else if (m.type === 'output') this.log.show(true)
    else if (m.type === 'choose') this.choose()
    else if (m.type === 'notice') vscode.window.showWarningMessage(m.text)
    else if (m.type === 'goto') this.goto(m.problem)
    else if (m.type === 'picture') this.save(m.name, m.png)
  }

  private show(list: Problem[]) {
    if (!this.root) return
    const files = new Map<string, vscode.Diagnostic[]>()
    for (const p of list) {
      const doc = vscode.workspace.textDocuments.find((d) => this.path(d.uri) === p.path)
      const at = new vscode.Position(Math.max(0, p.line - 1), Math.max(0, p.column - 1))
      const word = doc && p.line <= doc.lineCount ? doc.getWordRangeAtPosition(at) : undefined
      const one = new vscode.Diagnostic(word ?? new vscode.Range(at, at.translate(0, 1)), p.message, vscode.DiagnosticSeverity.Error)
      one.source = 'quick-ricer'
      files.set(p.path, [...(files.get(p.path) ?? []), one])
    }
    this.problems.clear()
    for (const [path, all] of files) this.problems.set(vscode.Uri.joinPath(this.root, path), all)
  }

  private async goto(p: Problem) {
    if (!this.root) return
    const at = new vscode.Position(Math.max(0, p.line - 1), Math.max(0, p.column - 1))
    const other = vscode.window.visibleTextEditors[0]?.viewColumn ?? vscode.ViewColumn.One
    await vscode.window.showTextDocument(vscode.Uri.joinPath(this.root, p.path), { viewColumn: other, selection: new vscode.Range(at, at) })
  }

  private async save(name: string, png: Uint8Array) {
    const uri = await vscode.window.showSaveDialog({ defaultUri: this.root && vscode.Uri.joinPath(this.root, `${name}.png`), filters: { Picture: ['png'] } })
    if (uri) await vscode.workspace.fs.writeFile(uri, new Uint8Array(png))
  }

  private dispose() {
    Preview.current = undefined
    for (const t of this.timers.values()) clearTimeout(t)
    this.watcher?.dispose()
    this.listeners.forEach((d) => d.dispose())
    this.problems.clear()
    vscode.commands.executeCommand('setContext', 'quickRicer.open', false)
  }
}

function page(webview: vscode.Webview, dist: vscode.Uri): string {
  const url = (path: string) => webview.asWebviewUri(vscode.Uri.joinPath(dist, path))
  // Qt's WebAssembly bindings build small functions at startup, which needs 'unsafe-eval'.
  const allow = `default-src 'none'; img-src ${webview.cspSource} blob: data:; font-src ${webview.cspSource} data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource} blob: 'wasm-unsafe-eval' 'unsafe-eval'; connect-src ${webview.cspSource} blob: data:; media-src blob:;`
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${allow}">
<link rel="stylesheet" href="${url('assets/index.css')}">
<title>Preview</title>
</head>
<body><div id="app"></div><script type="module" src="${url('assets/index.js')}"></script></body>
</html>`
}

export function activate(context: vscode.ExtensionContext) {
  const log = vscode.window.createOutputChannel('quick-ricer')
  const problems = vscode.languages.createDiagnosticCollection('quick-ricer')
  const preview = async (uri?: vscode.Uri) => {
    const file = uri ?? vscode.window.activeTextEditor?.document.uri ?? (await vscode.workspace.findFiles('**/shell.qml', settings().get('ignore', ''), 1))[0]
    if (!file || !isQml(file)) return void vscode.window.showInformationMessage('Open a QML file to preview it.')
    await Preview.show(context, log, problems, file)
  }
  context.subscriptions.push(
    log,
    problems,
    vscode.commands.registerCommand('quickRicer.preview', preview),
    vscode.commands.registerCommand('quickRicer.library', () => openLibrary(context, preview)),
    vscode.commands.registerCommand('quickRicer.picture', () => Preview.current?.post({ type: 'picture' })),
    vscode.commands.registerCommand('quickRicer.reload', () => Preview.current?.post({ type: 'reload' })),
    vscode.commands.registerCommand('quickRicer.wallpaper', () => Preview.current?.choose()),
    vscode.commands.registerCommand('quickRicer.output', () => log.show(true)),
    { dispose: () => Preview.current?.panel.dispose() },
  )
}
