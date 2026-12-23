import { closeSearchPanel, findNext, findPrevious, getSearchQuery, replaceAll, replaceNext, SearchQuery, setSearchQuery } from '@codemirror/search'
import type { EditorView, Panel, ViewUpdate } from '@codemirror/view'

const MOST = 999
const icon = (path: string) => `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`

type Tags = { input: HTMLInputElement; button: HTMLButtonElement; span: HTMLSpanElement; div: HTMLDivElement }
function make<K extends keyof Tags>(tag: K, className: string, props: Record<string, unknown> = {}, ...children: Node[]): Tags[K] {
  const el = document.createElement(tag) as Tags[K]
  Object.assign(el, { className, ...props })
  el.append(...children)
  return el
}
const button = (label: string, look: string, run: () => void, className = 'icon s') => {
  const el = make('button', className, { type: 'button', title: label, innerHTML: look, onclick: run })
  el.setAttribute('aria-label', label)
  return el
}

/** Find and replace, in one row that opens to two. */
export function findPanel(view: EditorView): Panel {
  let query = getSearchQuery(view.state)
  const words = make('input', 'field', { placeholder: 'Find', value: query.search, spellcheck: false })
  words.setAttribute('main-field', 'true')
  words.setAttribute('aria-label', 'Find')
  const other = make('input', 'field', { placeholder: 'Replace with', value: query.replace, spellcheck: false })
  other.setAttribute('aria-label', 'Replace with')
  const count = make('span', 'mut count')
  count.setAttribute('role', 'status')

  const set = (change: Partial<{ caseSensitive: boolean; wholeWord: boolean; regexp: boolean }> = {}) => {
    const next = new SearchQuery({ search: words.value, replace: other.value, caseSensitive: query.caseSensitive, wholeWord: query.wholeWord, regexp: query.regexp, ...change })
    if (!next.eq(query)) view.dispatch({ effects: setSearchQuery.of((query = next)) })
    show()
  }
  const toggle = (label: string, text: string, key: 'caseSensitive' | 'wholeWord' | 'regexp') => {
    const el = button(label, text, () => { set({ [key]: !query[key] }); words.focus() }, 'way')
    return { el, show: () => el.setAttribute('aria-pressed', String(query[key])) }
  }
  const ways = [toggle('Match case', 'Aa', 'caseSensitive'), toggle('Whole word', 'ab', 'wholeWord'), toggle('Regular expression', '.*', 'regexp')]

  const show = () => {
    for (const w of ways) w.show()
    words.classList.toggle('bad', !!query.search && !query.valid)
    if (!query.search || !query.valid) return void (count.textContent = query.search ? 'Not valid' : '')
    const here = view.state.selection.main
    let total = 0, at = 0
    const found = query.getCursor(view.state)
    for (let m = found.next(); !m.done && total <= MOST; m = found.next()) {
      total++
      if (m.value.from === here.from && m.value.to === here.to) at = total
    }
    count.textContent = !total ? 'No results' : total > MOST ? `${MOST}+` : at ? `${at} of ${total}` : `${total} found`
  }

  const more = make('div', 'row2', {}, other, button('Replace', 'Replace', () => { replaceNext(view); show() }, 'btn'), button('Replace all', 'All', () => { replaceAll(view); show() }, 'btn'))
  const open = button('Replace', icon('<path d="m9 18 6-6-6-6"/>'), () => {
    const on = dom.classList.toggle('open')
    open.setAttribute('aria-expanded', String(on))
    more.inert = !on
    ;(on ? other : words).focus()
  })
  open.classList.add('more')
  open.setAttribute('aria-expanded', 'false')
  more.inert = true
  const dom = make('div', 'find-panel', {},
    make('div', 'row1', {}, open, make('div', 'box', {}, words, ...ways.map((w) => w.el)), count,
      button('Previous match', icon('<path d="m18 15-6-6-6 6"/>'), () => { findPrevious(view) }), button('Next match', icon('<path d="m6 9 6 6 6-6"/>'), () => { findNext(view) }),
      button('Close', icon('<path d="M18 6 6 18M6 6l12 12"/>'), () => { closeSearchPanel(view) })),
    make('div', 'more-box', {}, more))

  words.oninput = other.oninput = () => set()
  dom.onkeydown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSearchPanel(view); view.focus() }
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    if (e.target === other) replaceNext(view)
    else (e.shiftKey ? findPrevious : findNext)(view)
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    dom, top: true,
    mount: () => { words.select(); show() },
    update(u: ViewUpdate) {
      for (const tr of u.transactions) for (const e of tr.effects) if (e.is(setSearchQuery) && !e.value.eq(query)) { query = e.value; words.value = query.search; other.value = query.replace }
      if (u.selectionSet || u.transactions.length) { clearTimeout(timer); timer = setTimeout(show, u.docChanged ? 120 : 0) }
    },
    destroy: () => clearTimeout(timer),
  }
}
