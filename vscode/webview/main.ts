import type { Data, Problem, ToExtension, ToPage } from '../src/protocol'
import { Engine, type Config, type EngineEvent } from '../../web/src/engine'
import { ICONS } from './icons'
import { drawer as slider, openList, pill, show } from './motion'
import './style.css'

declare function acquireVsCodeApi(): { postMessage(m: ToExtension): void; getState(): any; setState(s: any): void }
const api = acquireVsCodeApi()
const send = (m: ToExtension) => api.postMessage(m)

// ---- state

const HARDWARE = { hasBattery: true, battery: 68, charging: false, hasSpeakers: true, volume: 45, muted: false, hasPlayer: true, playing: true, title: 'Test track', artist: 'Test artist', workspace: 1, wifi: true, wifiName: 'Test network', bluetooth: true, profile: 1, cpu: 32, memory: 54, trayIcons: true, notifications: 2, sent: 0, notifyTitle: 'Test message', notifyBody: 'This is what a notification looks like.', notifyUrgent: false, hasWifi: true, hasBluetooth: true }
const SCREENS = ['1280x720', '1920x1080', '2560x1080', '1080x1920']
const LEAST = 0.05, MOST = 5
const STEPS = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 5]
const ZOOMS = [{ value: 'fit', label: 'Fit' }, { value: 'width', label: 'Fit width' }, { value: 'height', label: 'Fit height' }, ...[0.25, 0.5, 0.75, 1, 1.5, 2, 3].map((n, k) => ({ value: String(n), label: `${n * 100}%`, after: k === 0 }))]
type Files = Record<string, Data>

const strip = (all: Record<string, string>) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k.replace(/^.*\/|\.jpg$/g, ''), v]))
const PICTURES = strip(import.meta.glob<string>('../../wallpapers/*.jpg', { query: '?url', import: 'default', eager: true }))
const SMALL = strip(import.meta.glob<string>('../../wallpapers/small/*.jpg', { query: '?url', import: 'default', eager: true }))
const NAMES = ['dunes', 'harbor', 'paper', 'night', 'moss', 'slate']

const kept = { picture: 'dunes', scope: 'shell' as 'shell' | 'file', screen: SCREENS[0], drawer: false, hardware: { ...HARDWARE }, ...api.getState() }
const keep = () => api.setState(kept)
let files: Files = {}
let name = 'preview'
let active = ''
let wallpaper = '#5b6b73'
let picturePath = ''
let ownUrl = ''
let zoomed: number | 'fit' | 'width' | 'height' = 'fit'
let size = { w: 0, h: 0 }
let focus = false
let shot = 0
let problems: Problem[] = []
let good: { files: Files; entry: string } | null = null
let run = { files, entry: '', quiet: false }

const canPreview = (path: string) => /\.qml$/.test(path) && path !== 'shell.qml' && path in files && !/^\s*pragma\s+Singleton/m.test(String(files[path]))
const isShell = () => 'shell.qml' in files && kept.scope === 'shell'
let widget = ''
const entry = () => {
  if (canPreview(active)) widget = active
  if (!(widget in files)) widget = Object.keys(files).find(canPreview) ?? ''
  return isShell() ? 'shell.qml' : widget || ('shell.qml' in files ? 'shell.qml' : '')
}

// ---- page

const CHEVRON = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'

type Child = Node | string | false | null
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) k in el ? ((el as any)[k] = v) : el.setAttribute(k, v)
  el.append(...children.filter((c): c is Node | string => c !== false && c !== null))
  return el
}
const icon = (id: keyof typeof ICONS, title: string, onclick: () => void) => {
  const b = h('button', { className: 'icon', title, onclick })
  b.setAttribute('aria-label', title)
  b.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[id]}</svg>`
  return b
}

const scopes = (['shell', 'file'] as const).map((v) => h('button', { onclick: () => { kept.scope = v; keep(); draw(); render() } }, v === 'shell' ? 'Shell' : 'Widget'))
/** The outline of a screen, so the shapes can be told apart at a glance. */
const outline = (s: string) => {
  const [w, t] = s.split('x').map(Number), k = 15 / Math.max(w, t)
  return `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="${9 - (w * k) / 2}" y="${9 - (t * k) / 2}" width="${w * k}" height="${t * k}" rx="1.75" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`
}
const sizeName = (s: string) => s.replace('x', ' × ')
const screens = h('button', { className: 'select', onclick: () => openList({ anchor: screens, label: 'Screen size', value: kept.screen, rows: SCREENS.map((s) => ({ value: s, label: sizeName(s), icon: outline(s) })), pick: (v) => { kept.screen = v; keep(); draw() } }) })
for (const [k, v] of [['aria-label', 'Screen size'], ['aria-haspopup', 'listbox'], ['aria-expanded', 'false']]) screens.setAttribute(k, v)
const label = h('span', { className: 'cut soft' })
const percent = h('button', { className: 'percent', title: 'Zoom', onclick: () => openList({
  anchor: percent, label: 'Zoom', value: String(zoomed), rows: ZOOMS, up: true,
  pick: (v) => { zoomed = v === 'fit' || v === 'width' || v === 'height' ? v : +v; layout() },
  typed: { value: String(Math.round(zoom() * 100)), unit: '%', label: 'Zoom in percent', pick: (text) => {
    const n = parseFloat(text.replace(',', '.')) / 100
    if (!(n > 0)) return false
    zoomed = Math.max(LEAST, Math.min(MOST, n))
    layout()
    return true
  } },
}) })
percent.setAttribute('aria-haspopup', 'dialog')
percent.setAttribute('aria-expanded', 'false')
const drawer = icon('sliders', 'Hardware', () => { kept.drawer = !kept.drawer; keep(); draw() })
const wall = h('button', { className: 'wall', title: 'Wallpaper', onclick: () => { const on = !!walls.hidden || walls.inert; if (on) drawWalls(); show(walls, on) } })
wall.setAttribute('aria-label', 'Wallpaper')
const walls = h('div', { className: 'walls', hidden: true, role: 'dialog', ariaLabel: 'Wallpaper' })
addEventListener('pointerdown', (e) => { if (!walls.contains(e.target as Node) && !wall.contains(e.target as Node)) show(walls, false) }, true)
addEventListener('keydown', (e) => { if (e.key === 'Escape') show(walls, false) })
const scope = h('div', { className: 'seg', role: 'group' }, ...scopes)
const scopePill = pill(scope)
const bar = h('header', {}, scope, screens, label, h('span', { className: 'grow' }), wall, drawer)
const float = h('div', { className: 'float' }, icon('minus', 'Zoom out', () => step(-1)), percent, icon('plus', 'Zoom in', () => step(1)), h('i'), icon('camera', 'Save a picture', picture), icon('reload', 'Reload', () => { good = null; render() }))
const frame = h('div', { className: 'frame' })
const stage = h('main', {}, frame)
const cover = h('div', { className: 'cover', role: 'status' }, 'Starting the preview')
const note = h('button', { className: 'note', hidden: true })
const panel = h('div', { className: 'hardware' })
const side = h('aside', { ariaLabel: 'Hardware' }, panel)
const slide = slider(side, (on) => { if (!on) release() })
document.getElementById('app')!.append(bar, h('div', { className: 'body' }, h('div', { className: 'view' }, stage, float, cover, note), side), walls)

// ---- hardware

type Key = keyof typeof HARDWARE
type Field = ['toggle' | 'range' | 'text', Key, string]
const GROUPS: { title: string; on?: Key; fields: Field[] }[] = [
  { title: 'Battery', on: 'hasBattery', fields: [['range', 'battery', 'Level'], ['toggle', 'charging', 'Charging']] },
  { title: 'Speakers', on: 'hasSpeakers', fields: [['range', 'volume', 'Volume'], ['toggle', 'muted', 'Muted']] },
  { title: 'Music', on: 'hasPlayer', fields: [['toggle', 'playing', 'Playing'], ['text', 'title', 'Title'], ['text', 'artist', 'Artist']] },
  { title: 'Notifications', fields: [['text', 'notifyTitle', 'Heading'], ['text', 'notifyBody', 'Text'], ['toggle', 'notifyUrgent', 'Urgent']] },
  { title: 'Network', fields: [['toggle', 'wifi', 'Wi-Fi'], ['text', 'wifiName', 'Name'], ['toggle', 'bluetooth', 'Bluetooth']] },
  { title: 'System', fields: [['range', 'cpu', 'Processor'], ['range', 'memory', 'Memory'], ['toggle', 'trayIcons', 'Tray icons']] },
]
const refreshers = new Map<Key, () => void>()
const workspaces = h('div', { className: 'seg wide', role: 'group' }, ...[1, 2, 3, 4, 5].map((n) => {
  const b = h('button', { onclick: () => setHardware({ workspace: n }) }, String(n))
  const before = refreshers.get('workspace')
  refreshers.set('workspace', () => { before?.(); b.setAttribute('aria-pressed', String(kept.hardware.workspace === n)) })
  return b
}))
{
  const place = pill(workspaces), mark = refreshers.get('workspace')!
  refreshers.set('workspace', () => { mark(); place() })
}
function setHardware(change: Partial<typeof HARDWARE>) {
  Object.assign(kept.hardware, change)
  keep()
  for (const key of Object.keys(change) as Key[]) refreshers.get(key)?.()
  configure()
}
function control([kind, key, text]: Field) {
  const input = h('input', { type: kind === 'toggle' ? 'checkbox' : kind, ariaLabel: text, min: '0', max: '100' })
  const amount = kind === 'range' ? h('output') : null
  input.oninput = () => setHardware({ [key]: kind === 'toggle' ? input.checked : kind === 'range' ? +input.value : input.value })
  refreshers.set(key, () => {
    if (kind === 'toggle') input.checked = kept.hardware[key]
    else if (input.value !== String(kept.hardware[key])) input.value = kept.hardware[key]
    if (amount) {
      amount.textContent = `${kept.hardware[key]}%`
      input.style.setProperty('--v', `${kept.hardware[key]}%`)
    }
  })
  return h('label', { className: kind }, h('span', {}, text), input, amount)
}
panel.append(
  ...GROUPS.map((g) => {
    const fields = h('div', {}, ...g.fields.map(control), g.title === 'Notifications' && h('button', { className: 'plain', onclick: () => setHardware({ sent: kept.hardware.sent + 1 }) }, 'Send'))
    const head = h('h2', {}, g.title)
    if (g.on) {
      const all = control(['toggle', g.on, `Has ${g.title.toLowerCase()}`])
      head.append(all.querySelector('input')!)
      const show = refreshers.get(g.on)!
      refreshers.set(g.on, () => { show(); fields.hidden = !kept.hardware[g.on!] })
    }
    return h('section', {}, head, fields)
  }),
  h('section', {}, h('h2', {}, 'Workspace'), workspaces),
  h('section', {}, h('div', { className: 'chips' },
    h('button', { className: 'plain', onclick: () => setHardware({ hasBattery: true, battery: 4, charging: false }) }, 'Low battery'),
    h('button', { className: 'plain', onclick: () => setHardware({ hasPlayer: true, title: 'A very long track title that keeps going well past the edge', artist: 'An artist with an equally long name' }) }, 'Long title'),
    h('button', { className: 'plain', onclick: () => setHardware({ hasBattery: false, hasSpeakers: false, hasPlayer: false, hasWifi: false, hasBluetooth: false, trayIcons: false }) }, 'Nothing connected'),
    h('button', { className: 'plain', onclick: () => setHardware({ ...HARDWARE, sent: kept.hardware.sent }) }, 'Reset'))),
)
refreshers.forEach((r) => r())

// ---- wallpaper

/** Qt's picture formats differ from the browser's, so an own picture becomes a JPEG no larger than it needs to be. */
async function prepare(data: Uint8Array): Promise<Blob> {
  const picture = await createImageBitmap(new Blob([data as BlobPart]))
  const scale = Math.min(1, 2560 / Math.max(picture.width, picture.height))
  const canvas = new OffscreenCanvas(Math.round(picture.width * scale), Math.round(picture.height * scale))
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
}
async function setOwn(data: Uint8Array | null, use: boolean) {
  if (!data) return
  try {
    const blob = await prepare(data)
    URL.revokeObjectURL(ownUrl)
    ownUrl = URL.createObjectURL(blob)
    if (use) kept.picture = 'own'
    keep()
    if (kept.picture === 'own') await usePicture()
  } catch { send({ type: 'notice', text: 'That file isn’t a picture the preview can open.' }) }
}
async function usePicture() {
  if (kept.picture === 'own' && !ownUrl) kept.picture = 'dunes'
  const url = kept.picture === 'own' ? ownUrl : PICTURES[kept.picture]
  const small = kept.picture === 'own' ? ownUrl : SMALL[kept.picture]
  wall.style.background = small ? `center / cover url("${small}")` : wallpaper
  if (!walls.hidden) drawWalls()
  const data = url ? new Uint8Array(await (await fetch(url)).arrayBuffer()) : null
  picturePath = await (await engine).setPicture(data)
  configure()
}
function drawWalls() {
  const choice = (id: string, label: string, back: string) => {
    const b = h('button', { title: label, onclick: () => { kept.picture = id; keep(); usePicture() } })
    b.style.background = back
    b.setAttribute('aria-label', label)
    b.setAttribute('aria-pressed', String(kept.picture === id))
    return b
  }
  walls.replaceChildren(...NAMES.map((n) => choice(n, n[0].toUpperCase() + n.slice(1), `center / cover url("${SMALL[n]}")`)), ...(ownUrl ? [choice('own', 'Your picture', `center / cover url("${ownUrl}")`)] : []), choice('', 'Plain color', wallpaper),
    h('button', { className: 'plain', onclick: () => { show(walls, false); send({ type: 'choose' }) } }, 'Choose…'))
}

// ---- drawing

/** A color from the editor's theme as #rrggbb, a little lighter or darker so widgets stand out. */
function backdrop(): string {
  const probe = h('i', { style: 'color: color-mix(in srgb, var(--vscode-editor-background, #1e1e1e) 82%, var(--vscode-editor-foreground, #ccc))' })
  document.body.append(probe)
  const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
  canvas.fillStyle = getComputedStyle(probe).color
  probe.remove()
  canvas.fillRect(0, 0, 1, 1)
  return '#' + [...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('')
}
let back = backdrop()
new MutationObserver(() => { back = backdrop(); configure() }).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-vscode-theme-id'] })

/** Counts the space under scrollbars too. Otherwise one that comes and goes would change the zoom it depends on. */
const room = () => ({ w: stage.offsetWidth, h: stage.offsetHeight - (isShell() ? 48 : 0) })
function zoom(): number {
  const { w, h: t } = room(), shell = isShell()
  const [sw, sh] = kept.screen.split('x').map(Number)
  const across = shell ? (w - 40) / sw : (w - 48) / size.w, down = shell ? (t - 40) / sh : (t - 120) / size.h
  const n = typeof zoomed === 'number' ? zoomed : !shell && !size.w ? 1 : zoomed === 'width' ? across : zoomed === 'height' ? down
    : shell ? Math.min(1, across, down) : Math.max(0.25, Math.min(1.5, across, down))
  // Graphics cards refuse pictures much larger than this.
  return Math.max(LEAST, Math.min(shell ? Math.min(MOST, 8000 / Math.max(sw, sh) / devicePixelRatio) : MOST, n))
}
function step(dir: 1 | -1) {
  const z = zoom()
  zoomed = (dir > 0 ? STEPS.find((s) => s > z + 0.01) : STEPS.findLast((s) => s < z - 0.01)) ?? z
  layout()
}
// Pinching on a trackpad arrives as a wheel with Ctrl held.
stage.addEventListener('wheel', (e) => {
  if (!e.ctrlKey && !e.metaKey) return
  e.preventDefault()
  zoomed = Math.max(LEAST, Math.min(MOST, zoom() * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 240)))
  layout()
}, { passive: false })

/** What was last drawn: the zoom and the space it was drawn for. */
let drawn = { z: 1, w: 0, h: 0 }
/** While the drawer moves, the last picture is stretched to fit. Drawing the QML at every step would drop frames. */
function hold() {
  stage.classList.add('held')
  const now = room()
  if (isShell()) frame.style.scale = String(zoom() / drawn.z)
  else Object.assign(frame.style, { width: `${drawn.w}px`, height: `${drawn.h}px`, translate: `${(now.w - drawn.w) / 2}px ${(now.h - drawn.h) / 2}px` })
}
function release() {
  if (!stage.classList.contains('held')) return
  stage.classList.remove('held')
  frame.style.scale = frame.style.translate = ''
  layout()
}
function layout() {
  const z = zoom()
  drawn = { z, ...room() }
  const [sw, sh] = kept.screen.split('x').map(Number)
  const shell = isShell()
  stage.classList.toggle('fill', !shell)
  frame.style.width = shell ? `${Math.round(sw * z)}px` : ''
  frame.style.height = shell ? `${Math.round(sh * z)}px` : ''
  percent.textContent = `${Math.round(z * 100)}%`
  configure()
}
function config(): Config {
  const [screenWidth, screenHeight] = kept.screen.split('x').map(Number)
  return { ...kept.hardware, scope: isShell() ? 'shell' : 'file', entry: entry(), zoom: zoom(), screenWidth, screenHeight, backdrop: back, wallpaper, picture: picturePath, focus, shot }
}
function draw() {
  const shell = isShell()
  scopes[0].hidden = !('shell.qml' in files)
  scopes.forEach((b, n) => b.setAttribute('aria-pressed', String((n === 0) === shell)))
  screens.hidden = !shell
  scopePill()
  screens.innerHTML = `${outline(kept.screen)}<span>${sizeName(kept.screen)}</span>${CHEVRON}`
  label.hidden = shell
  label.textContent = `${entry().replace(/^.*\//, '')}${size.w ? `  ${size.w} × ${size.h}` : ''}`
  slide(kept.drawer)
  drawer.setAttribute('aria-pressed', String(kept.drawer))
  layout()
}

// ---- running

let live = false
const here = import.meta.url
const scripts = ['qtloader.js', 'qml_engine.js'].map(async (file) => {
  const code = await (await fetch(new URL('../qml-runtime/' + file, here))).blob()
  return [file, URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))]
})
const engine = Promise.all(scripts).then((list) => {
  ;(globalThis as any).qmlboxFiles = Object.fromEntries(list)
  return new Engine(frame, onEvent)
})
let started: Engine | undefined
engine.then((e) => (started = e))
const configure = () => { if (live) started?.setConfig(config()) }

function render(quiet = false) {
  if (!quiet) { run = { files: { ...files }, entry: entry(), quiet }; problems = [] } else run = { ...run, quiet }
  if (!entry()) { show(cover, true); cover.textContent = 'Open a QML file to preview it.'; return }
  const from = quiet ? good!.files : run.files
  engine.then((e) => e.render(from, config())).catch((e) => { show(cover, true); cover.textContent = `The preview couldn’t start. ${e instanceof Error ? e.message : e}` })
}

function report(stale = false) {
  send({ type: 'problems', list: problems })
  const first = problems.find((p) => !/^Type \w+ unavailable/.test(p.message)) ?? problems[0]
  show(note, !!first)
  if (first) {
    note.replaceChildren(h('span', {}, first.message), h('small', {}, `${first.path}:${first.line}${stale ? ' · last working version shown' : ''}`))
    note.onclick = () => send({ type: 'goto', problem: first })
  }
}

function onEvent(e: EngineEvent) {
  const mine = run
  if (e.kind === 'progress') { if (!live && e.percent < 100) cover.textContent = `Starting the preview  ${e.percent}%` }
  else if (e.kind === 'loaded') {
    live = true
    show(cover, false, 200)
    size = { w: e.width, h: e.height }
    if (!mine.quiet) {
      good = { files: mine.files, entry: mine.entry }
      // Warnings arrive after loading, so give them a moment.
      setTimeout(() => { if (run === mine) report() }, 120)
    }
    draw()
  } else if (e.kind === 'failed') {
    live = true
    show(cover, false, 200)
    if (mine.quiet) return
    setTimeout(() => {
      if (run !== mine) return
      const back = good?.entry === mine.entry
      report(back)
      if (back) render(true)
    }, 60)
  } else if (mine.quiet && (e.kind === 'problem' || e.kind === 'console')) return
  else if (e.kind === 'problem') {
    if (problems.some((p) => p.path === e.path && p.line === e.line && p.message === e.message)) return
    problems = [...problems, { path: e.path, line: e.line, column: e.column, message: e.message }]
    if (good && run.files === good.files) report()
  } else if (e.kind === 'console') send({ type: 'console', text: e.message })
  else if (e.kind === 'command') send({ type: 'command', text: e.command })
  else if (e.kind === 'set') setHardware({ [e.key]: e.value })
  else if (e.kind === 'touched') { focus = true; configure() }
  else if (e.kind === 'shot') e.png ? send({ type: 'picture', name: isShell() ? name : entry().replace(/^.*\/|\.qml$/g, ''), png: e.png }) : send({ type: 'notice', text: 'Couldn’t make a picture of the preview.' })
}
function picture() {
  shot++
  configure()
}

addEventListener('pointerdown', () => { if (focus) { focus = false; configure() } })
addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus() && focus) { focus = false; configure() } }))
new ResizeObserver(() => { if (Object.keys(files).length) side.classList.contains('gliding') ? hold() : layout() }).observe(stage)

addEventListener('message', ({ data: m }: MessageEvent<ToPage>) => {
  if (m.type === 'open') {
    ;({ files, name, wallpaper } = m)
    active = m.entry
    good = null
    if (active !== 'shell.qml' && 'shell.qml' in files && canPreview(active)) kept.scope = 'file'
    else if (active === 'shell.qml') kept.scope = 'shell'
    draw()
    render()
    setOwn(m.picture, false).then(() => kept.picture !== 'own' || !ownUrl ? usePicture() : undefined)
  } else if (m.type === 'own') setOwn(m.data, true)
  else if (m.type === 'change') {
    if (m.data === null) { if (!(m.path in files)) return; delete files[m.path] }
    else if (files[m.path] === m.data) return
    else files[m.path] = m.data
    draw()
    render()
  } else if (m.type === 'entry') {
    const before = entry()
    active = m.path
    if (active === 'shell.qml') kept.scope = 'shell'
    else if (canPreview(active)) kept.scope = 'file'
    draw()
    if (entry() !== before) { size = { w: 0, h: 0 }; render() }
  } else if (m.type === 'wallpaper') { wallpaper = m.color; usePicture() }
  else if (m.type === 'picture') picture()
  else if (m.type === 'reload') { good = null; render() }
})
send({ type: 'ready' })
