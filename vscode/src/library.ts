import * as vscode from 'vscode'

interface Widget { id: string; name: string; description: string; author: string; license: string; entry: string; kind: string; tags?: string[]; palette?: string[] }
const KINDS = ['bar', 'panel', 'desktop', 'overlay']
const TITLES: Record<string, string> = { '': 'All', bar: 'Bar', panel: 'Panels', desktop: 'Desktop', overlay: 'Overlays' }
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

async function widgets(folder: vscode.Uri): Promise<Widget[]> {
  const found = await vscode.workspace.fs.readDirectory(folder)
  const all = await Promise.all(found.filter(([, type]) => type & vscode.FileType.Directory).map(async ([id]) => JSON.parse(new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(folder, id, 'widget.json')))) as Widget))
  return all.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.name.localeCompare(b.name))
}

/** Puts the widget in a `widgets` folder next to shell.qml, without replacing anything. */
async function add(folder: vscode.Uri, w: Widget, preview: (uri: vscode.Uri) => Promise<void>) {
  const code = await vscode.workspace.fs.readFile(vscode.Uri.joinPath(folder, w.id, w.entry))
  const [shell] = await vscode.workspace.findFiles('**/shell.qml', '**/node_modules/**', 1)
  const base = shell ? vscode.Uri.joinPath(shell, '..') : vscode.workspace.workspaceFolders?.[0]?.uri
  let uri: vscode.Uri
  if (base) {
    uri = vscode.Uri.joinPath(base, 'widgets', w.entry)
    const exists = await vscode.workspace.fs.stat(uri).then(() => true, () => false)
    if (exists) vscode.window.showInformationMessage(`${w.entry} is already in this project.`)
    else await vscode.workspace.fs.writeFile(uri, code)
  } else {
    const chosen = await vscode.window.showSaveDialog({ filters: { QML: ['qml'] }, saveLabel: 'Add' })
    if (!chosen) return
    uri = chosen
    await vscode.workspace.fs.writeFile(uri, code)
  }
  await vscode.window.showTextDocument(uri, { viewColumn: vscode.ViewColumn.One })
  await preview(uri)
}

let panel: vscode.WebviewPanel | undefined
export async function openLibrary(context: vscode.ExtensionContext, preview: (uri: vscode.Uri) => Promise<void>) {
  if (panel) return panel.reveal()
  const folder = vscode.Uri.joinPath(context.extensionUri, 'webview', 'library')
  const list = await widgets(folder)
  panel = vscode.window.createWebviewPanel('quickRicer.library', 'Widget library', vscode.ViewColumn.One, { enableScripts: true, enableFindWidget: true, localResourceRoots: [folder] })
  panel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'media', 'icon.png')
  panel.onDidDispose(() => (panel = undefined))
  panel.webview.onDidReceiveMessage((id: string) => {
    const w = list.find((x) => x.id === id)
    if (w) add(folder, w, preview).then(undefined, (e) => vscode.window.showErrorMessage(`Couldn’t add ${w.name}: ${e.message ?? e}`))
  })
  const nonce = [...Array(24)].map(() => Math.floor(Math.random() * 36).toString(36)).join('')
  const card = (w: Widget) => `<button data-id="${w.id}" data-text="${escape([w.name, w.description, w.kind, ...(w.tags ?? [])].join(' ').toLowerCase())}">
<span class="pic ${w.kind}" style="--tint: ${escape(w.palette?.[2] ?? '#888888')}"><img alt="" src="${panel!.webview.asWebviewUri(vscode.Uri.joinPath(folder, w.id, 'preview.png'))}"></span><b>${escape(w.name)}</b><small>${escape(w.description)}</small></button>`
  const cards = KINDS.map((k) => `<section data-kind="${k}"><h2>${TITLES[k]}</h2><div>${list.filter((w) => w.kind === k).map(card).join('')}</div></section>`).join('')
  panel.webview.html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${panel.webview.cspSource}; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';"><title>Widget library</title>
<style>
body { padding: 20px 24px; font: 13px/1.45 var(--vscode-font-family); color: var(--vscode-foreground); }
header { display: flex; flex-wrap: wrap; gap: 12px 16px; align-items: center; margin-bottom: 18px; }
input { width: 260px; height: 28px; box-sizing: border-box; padding: 0 8px; font: inherit; color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, transparent); border-radius: 4px; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; text-align: left; cursor: pointer; }
:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
nav { position: relative; }
nav button { position: relative; z-index: 1; height: 26px; padding: 0 10px; border-radius: 13px; opacity: 0.8; transition: color 0.12s, opacity 0.12s; }
nav button:hover { opacity: 1; }
nav button[aria-pressed=true] { color: var(--vscode-foreground); opacity: 1; }
nav i { position: absolute; border-radius: 13px; background: color-mix(in srgb, var(--vscode-foreground) 17%, transparent); transition: left, right; transition-timing-function: cubic-bezier(0.25, 0.7, 0.2, 1); }
@keyframes appear { from { opacity: 0; } }
section { animation: appear 0.16s ease-out; }
main { display: grid; gap: 28px; max-width: 1200px; }
h2 { margin: 0 0 10px; font-size: 13px; font-weight: 600; }
section > div { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 24px 16px; }
section button { display: grid; align-content: start; }
.pic { height: 196px; margin-bottom: 8px; border-radius: 10px; background: color-mix(in oklab, var(--tint) 30%, color-mix(in srgb, var(--vscode-editor-background) 80%, var(--vscode-foreground))); display: grid; grid-template: 100% / 100%; place-items: center; overflow: hidden; }
.pic.bar { height: 116px; }
img { max-width: 86%; max-height: 82%; object-fit: contain; transition: scale 0.18s ease-out; }
section button:hover img { scale: 1.04; }
b { font-weight: 600; }
small { font-size: 12px; color: var(--vscode-descriptionForeground); }
[hidden] { display: none; }
body.vscode-reduce-motion * { animation: none !important; transition: none !important; }
</style></head><body>
<header><input type="search" placeholder="Search ${list.length} widgets" aria-label="Search widgets"><nav>${['', ...KINDS].map((k) => `<button data-filter="${k}" aria-pressed="${!k}">${TITLES[k]}</button>`).join('')}<i aria-hidden="true"></i></nav></header>
<main>${cards}</main>
<script nonce="${nonce}">
const api = acquireVsCodeApi(), search = document.querySelector('input'), groups = [...document.querySelectorAll('section')], cards = [...document.querySelectorAll('section button')], tabs = [...document.querySelectorAll('nav button')]
let kind = ''
const show = () => { cards.forEach((c) => (c.hidden = !c.dataset.text.includes(search.value.trim().toLowerCase()))); groups.forEach((g) => (g.hidden = (kind && g.dataset.kind !== kind) || !g.querySelector('button:not([hidden])'))) }
search.oninput = show
tabs.forEach((t) => (t.onclick = () => { kind = t.dataset.filter; tabs.forEach((x) => x.setAttribute('aria-pressed', x === t)); show(); place(true) }))
// The edge in front moves faster than the one behind, so the highlight stretches on the way.
const nav = document.querySelector('nav'), mark = nav.querySelector('i')
let was = 0
function place(glide) {
  const on = nav.querySelector('[aria-pressed=true]'), x = on.offsetLeft
  mark.style.transitionDuration = !glide ? '0s' : x > was ? '0.3s, 0.16s' : '0.16s, 0.3s'
  Object.assign(mark.style, { top: on.offsetTop + 'px', height: on.offsetHeight + 'px', left: x + 'px', right: nav.clientWidth - x - on.offsetWidth + 'px' })
  was = x
}
new ResizeObserver(() => place(false)).observe(nav)
cards.forEach((c) => (c.onclick = () => api.postMessage(c.dataset.id)))
// Pictures are drawn at double size.
document.querySelectorAll('img').forEach((i) => { const fit = () => (i.style.width = i.naturalWidth / 2 + 'px'); i.complete ? fit() : (i.onload = fit) })
</script></body></html>`
}
