import { autocompletion, closeBrackets, closeBracketsKeymap, completeAnyWord, completionKeymap, type CompletionContext } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from '@codemirror/commands'
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, indentService, indentUnit, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint'
import { highlightSelectionMatches, openSearchPanel, search, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, type Extension, type StateEffect } from '@codemirror/state'
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, scrollPastEnd } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { findPanel } from './find'
import { EASE, still } from './motion'
import { get, onFlush, set, setText, useStore, type Problem } from './store'

const KEYWORDS = new Set('import as pragma property readonly required default signal function component enum on id var let const return if else for while of in new true false null undefined switch case break continue typeof this async await try catch throw'.split(' '))
const TYPES = 'Item Rectangle Text Image Row Column Grid Flow Repeater Loader Timer MouseArea TapHandler HoverHandler WheelHandler DragHandler Behavior NumberAnimation ColorAnimation SequentialAnimation ParallelAnimation Connections Binding Component QtObject Shape ShapePath PathSvg ListView Flickable RowLayout ColumnLayout GridLayout ShellRoot PanelWindow FloatingWindow PopupWindow Scope Singleton Variants LazyLoader SystemClock Process IpcHandler Quickshell UPower UPowerDeviceState Pipewire PwObjectTracker Mpris Hyprland ClippingRectangle IconImage FileView DesktopEntries SystemTray NotificationServer Networking Bluetooth PowerProfiles'.split(' ')
const PROPS = 'anchors width height implicitWidth implicitHeight radius color border opacity visible enabled spacing padding text font x y z scale rotation clip margins source model delegate running repeat interval onTriggered onClicked onTapped fillMode elide horizontalAlignment verticalAlignment'.split(' ')

const qml = StreamLanguage.define<{ comment: boolean }>({
  name: 'qml',
  startState: () => ({ comment: false }),
  token(stream, state) {
    if (state.comment) {
      if (stream.skipTo('*/')) { stream.match('*/'); state.comment = false } else stream.skipToEnd()
      return 'comment'
    }
    if (stream.eatSpace()) return null
    if (stream.match('//')) { stream.skipToEnd(); return 'comment' }
    if (stream.match('/*')) { state.comment = true; return 'comment' }
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/) || stream.match(/^'(?:[^'\\]|\\.)*'?/) || stream.match(/^`(?:[^`\\]|\\.)*`?/)) return 'string'
    if (stream.match(/^(?:0x[\da-f]+|\d+(?:\.\d+)?)/i)) return 'number'
    const word = stream.match(/^[A-Za-z_]\w*/) as RegExpMatchArray | null
    if (word) {
      if (KEYWORDS.has(word[0])) return 'keyword'
      if (/^[A-Z]/.test(word[0])) return 'typeName'
      if (stream.match(/^\s*:/, false)) return 'propertyName'
      return 'variableName'
    }
    stream.next()
    return null
  },
  languageData: { commentTokens: { line: '//', block: { open: '/*', close: '*/' } }, closeBrackets: { brackets: ['(', '[', '{', '"', "'"] } },
})

const indentation = indentService.of((cx, pos) => {
  const after = cx.textAfterPos(pos)
  const row = cx.state.doc.lineAt(pos)
  const before = pos !== row.from ? cx.state.sliceDoc(row.from, pos) : row.number > 1 ? cx.state.doc.line(row.number - 1).text : ''
  const base = /^\s*/.exec(before)![0].length
  const opens = /[{([]\s*(\/\/.*)?$/.test(before)
  return Math.max(0, base + (opens ? cx.unit : 0) - (/^\s*[})\]]/.test(after) ? cx.unit : 0))
})

const colors = HighlightStyle.define([
  { tag: t.keyword, color: 'var(--c-key)' },
  { tag: t.string, color: 'var(--c-str)' },
  { tag: t.number, color: 'var(--c-num)' },
  { tag: t.typeName, color: 'var(--c-type)' },
  { tag: t.propertyName, color: 'var(--c-prop)' },
  { tag: t.comment, color: 'var(--c-com)' },
])

const arrow = (open: boolean) => {
  const el = document.createElement('span')
  el.className = open ? 'fold open' : 'fold'
  el.title = open ? 'Fold' : 'Unfold'
  el.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>'
  return el
}

const look = EditorView.theme({
  '&': { height: '100%', color: 'var(--ink)', backgroundColor: 'var(--editor)', fontSize: 'var(--code)' },
  '.cm-scroller': { fontFamily: '"JetBrains Mono", ui-monospace, monospace', lineHeight: '1.6', fontVariantLigatures: 'none' },
  '&.cm-focused': { outline: 'none' },
  '.cm-content': { padding: '10px 0', caretColor: 'var(--ink)' },
  '.cm-line': { padding: '0 16px 0 6px', transition: 'background-color 0.12s' },
  '.cm-gutters': { backgroundColor: 'var(--editor)', color: 'var(--faint)', border: 'none', paddingLeft: '4px' },
  '.cm-gutterElement': { transition: 'color 0.12s' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--ink)' },
  '.cm-activeLine': { backgroundColor: 'var(--line-hl)' },
  // The caret glides between places instead of jumping.
  '.cm-cursor': { borderLeft: '2px solid var(--caret)', marginLeft: '-1px', borderRadius: '1px', transition: 'left 0.07s ease-out, top 0.07s ease-out' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'var(--select) !important' },
  '.cm-selectionMatch': { backgroundColor: 'var(--match)' },
  '&.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--match)', outline: 'none' },
  '.cm-foldGutter .cm-gutterElement': { display: 'flex', alignItems: 'center', width: '16px' },
  '.fold': { display: 'grid', placeItems: 'center', width: '16px', height: '16px', borderRadius: '4px', color: 'var(--mut)', transition: 'opacity 0.14s, background-color 0.12s' },
  '.fold.open': { opacity: '0' },
  '.fold.open svg': { rotate: '90deg' },
  '.cm-gutters:hover .fold.open': { opacity: '1' },
  '.fold:hover': { backgroundColor: 'var(--hover)', color: 'var(--ink)' },
  '.cm-foldPlaceholder': { background: 'var(--field)', border: 'none', borderRadius: '4px', color: 'var(--mut)', margin: '0 2px', padding: '0 7px' },
  '.cm-foldPlaceholder:hover': { background: 'var(--line)', color: 'var(--ink)' },
  '.cm-panels': { backgroundColor: 'var(--panel)', color: 'var(--ink)', borderColor: 'var(--line)' },
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--line)' },
  '.cm-tooltip': { backgroundColor: 'var(--raise)', color: 'var(--ink)', border: 'none', borderRadius: '8px', boxShadow: 'var(--shadow)', overflow: 'hidden' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: '"JetBrains Mono", monospace', fontSize: '12px', padding: '4px', maxHeight: '200px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { height: '24px', lineHeight: '24px', padding: '0 8px', borderRadius: '5px' },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'var(--acc)', color: 'var(--on-acc)' },
  '.cm-completionMatchedText': { textDecoration: 'none', fontWeight: '700' },
  '.cm-diagnostic': { padding: '6px 10px', fontSize: '12px', borderLeft: 'none' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--err) 1px', textUnderlineOffset: '3px' },
  '.cm-gutter-lint': { width: '10px' },
  '.cm-lint-marker': { width: '7px', height: '7px', marginTop: '7px' },
  '.cm-lint-marker-error': { content: '""', background: 'var(--err)', borderRadius: '50%' },
})

function complete(cx: CompletionContext) {
  const word = cx.matchBefore(/[A-Za-z_]\w*/)
  if (!word || (word.from === word.to && !cx.explicit)) return null
  const p = get().project
  const own = p ? Object.keys(p.files).filter((f) => /(^|\/)[A-Z]\w*\.qml$/.test(f)).map((f) => f.replace(/^.*\/|\.qml$/g, '')) : []
  return {
    from: word.from,
    options: [...new Set([...own, ...TYPES])].map((label) => ({ label, type: 'class' })).concat(PROPS.map((label) => ({ label, type: 'property' })), [...KEYWORDS].map((label) => ({ label, type: 'keyword' }))),
    validFor: /^\w*$/,
  }
}

/** Words from the file itself, without the ones listed above. */
async function words(cx: CompletionContext) {
  const known = new Set(complete(cx)?.options.map((o) => o.label))
  const found = await completeAnyWord(cx)
  return found && { ...found, options: found.options.filter((o) => !known.has(o.label)) }
}

const wrapping = new Compartment()

/** One view, one saved state per file, so undo history and cursors survive tab switches. */
class Editors {
  view: EditorView | null = null
  private states = new Map<string, EditorState>()
  private path = ''
  private spots = new Map<string, StateEffect<unknown>>()
  private project = ''
  private pending = ''
  private timer: ReturnType<typeof setTimeout> | undefined

  private extensions(path: string): Extension {
    return [
      lineNumbers(), foldGutter({ markerDOM: arrow }), lintGutter(), highlightActiveLineGutter(), history(), drawSelection(), indentOnInput(), bracketMatching(), closeBrackets(), highlightActiveLine(), highlightSelectionMatches(), scrollPastEnd(),
      autocompletion({ override: [complete, words], icons: false }), search({ top: true, createPanel: findPanel }),
      EditorState.allowMultipleSelections.of(true), indentUnit.of('    '), EditorState.tabSize.of(4), syntaxHighlighting(colors), look,
      /\.(qml|js|mjs)$/.test(path) ? [qml, indentation] : [],
      wrapping.of(get().prefs.wrap ? EditorView.lineWrapping : []),
      EditorView.contentAttributes.of({ 'aria-label': path }),
      keymap.of([...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...defaultKeymap.filter((k) => k.key !== 'Mod-Enter'), indentWithTab]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) this.pending = path
        if (u.docChanged || u.selectionSet) this.track(u.state)
      }),
    ]
  }

  private track(state: EditorState) {
    const pos = state.selection.main.head
    const line = state.doc.lineAt(pos)
    const cursor = { line: line.number, column: pos - line.from + 1 }
    const old = get().cursor
    if (cursor.line !== old.line || cursor.column !== old.column) set({ cursor })
    clearTimeout(this.timer)
    this.timer = setTimeout(this.flush, this.pending ? 110 : 40)
  }

  /** The rest of the app hears about edits in a pause between keys, not on every one. */
  flush = () => {
    clearTimeout(this.timer)
    if (!this.view) return
    const path = this.pending
    this.pending = ''
    if (path && path === this.path) setText(path, this.view.state.doc.toString())
    const pos = this.view.state.selection.main.head
    if (pos !== get().pos) set({ pos })
  }

  private fresh(path: string) {
    return EditorState.create({ doc: String(get().project?.files[path] ?? ''), extensions: this.extensions(path) })
  }

  mount(parent: HTMLElement) {
    this.view = new EditorView({ parent })
    this.path = ''
  }
  unmount() {
    this.flush()
    this.keep()
    this.view?.destroy()
    this.view = null
  }

  /** Remembers the open file as it is, down to how far it is scrolled. */
  private keep() {
    if (!this.view || !this.path) return
    this.states.set(this.path, this.view.state)
    this.spots.set(this.path, this.view.scrollSnapshot())
  }

  show(project: string, path: string) {
    if (project === this.project) this.flush()
    this.pending = ''
    const other = path !== this.path
    if (project !== this.project) { this.states.clear(); this.spots.clear() }
    else if (other) this.keep()
    this.project = project
    const text = String(get().project?.files[path] ?? '')
    let state = this.states.get(path)
    if (!state || state.doc.toString() !== text) { state = this.fresh(path); this.spots.delete(path) }
    this.path = path
    this.view?.setState(state)
    this.track(state)
    this.wrap(get().prefs.wrap)
    const v = this.view
    if (!v || !other) return
    const spot = this.spots.get(path)
    if (spot) v.dispatch({ effects: spot })
    else v.scrollDOM.scrollTo(0, 0)
    if (!still()) v.scrollDOM.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 150, easing: EASE })
  }

  /** Moves the text to a place. Near ones scroll there, so you can see where you went. */
  private reveal(pos: number) {
    const v = this.view!, box = v.scrollDOM
    const line = v.lineBlockAt(pos)
    const top = Math.max(0, line.top - (box.clientHeight - line.height) / 2)
    const far = Math.abs(top - box.scrollTop)
    if (still() || far > box.clientHeight * 6) return v.dispatch({ effects: EditorView.scrollIntoView(pos, { y: 'center' }) })
    if (line.top >= box.scrollTop + 24 && line.bottom <= box.scrollTop + box.clientHeight - 24) return v.dispatch({ effects: EditorView.scrollIntoView(pos) })
    box.scrollTo({ top, behavior: 'smooth' })
  }

  forget(paths: string[]) {
    for (const p of paths) this.states.delete(p)
    if (paths.includes(this.path)) this.show(this.project, this.path)
  }

  wrap(on: boolean) {
    this.view?.dispatch({ effects: wrapping.reconfigure(on ? EditorView.lineWrapping : []) })
  }

  /** Every change made outside the text area goes through here, so Undo covers it. */
  replace(path: string, from: number, to: number, insert: string) {
    if (path === this.path && this.view) {
      this.view.dispatch({ changes: { from, to, insert }, userEvent: 'input.inspector' })
      this.flush()
      return
    }
    const text = String(get().project?.files[path] ?? '')
    const state = (this.states.get(path)?.doc.toString() === text && this.states.get(path)) || this.fresh(path)
    const next = state.update({ changes: { from, to, insert } }).state
    this.states.set(path, next)
    setText(path, next.doc.toString())
  }

  goto(line: number, column = 1) {
    const v = this.view
    if (!v) return
    const at = v.state.doc.line(Math.min(Math.max(1, line), v.state.doc.lines))
    const pos = Math.min(at.to, at.from + column - 1)
    v.dispatch({ selection: { anchor: pos } })
    v.contentDOM.focus({ preventScroll: true })
    this.reveal(pos)
  }

  select(from: number, to: number) {
    const v = this.view
    if (!v || to > v.state.doc.length) return
    v.dispatch({ selection: { anchor: from, head: to } })
    this.reveal(from)
  }

  mark(problems: Problem[]) {
    const v = this.view
    if (!v) return
    const list: Diagnostic[] = problems
      .filter((p) => p.path === this.path && p.line <= v.state.doc.lines)
      .map((p) => {
        const line = v.state.doc.line(p.line)
        const from = Math.min(line.to, line.from + Math.max(0, p.column - 1))
        const word = /^[\w.]+/.exec(v.state.sliceDoc(from, line.to))
        return { from, to: Math.min(line.to, from + (word?.[0].length ?? 1)), severity: 'error', message: p.message }
      })
    v.dispatch(setDiagnostics(v.state, list))
  }

  undo() { if (this.view) { undo(this.view); this.view.focus() } }
  redo() { if (this.view) { redo(this.view); this.view.focus() } }
  find() { if (this.view) openSearchPanel(this.view) }
}

export const editors = new Editors()
onFlush(editors.flush)
useStore.subscribe((s, old) => { if (s.prefs.wrap !== old.prefs.wrap) editors.wrap(s.prefs.wrap) })
