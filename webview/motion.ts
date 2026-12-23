/** Movement, and the lists that open from the toolbar. The web app has the same in React. */

const EASE = 'cubic-bezier(0.25, 0.7, 0.2, 1)'
export const still = () => document.body.classList.contains('vscode-reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fades an element out, then hides it. Showing it again halfway is fine. */
export function show(el: HTMLElement, on: boolean, ms = 120) {
  const leaving = el.getAnimations().find((a) => a.id === 'leave')
  if (on) { leaving?.cancel(); el.inert = false; el.hidden = false; return }
  if (el.hidden || leaving) return
  el.inert = true
  const end = () => { el.hidden = true; el.inert = false }
  if (still()) return end()
  const a = el.animate([{}, { opacity: 0 }], { id: 'leave', duration: ms, easing: 'ease-out' })
  a.onfinish = end
}

/**
 * The highlight behind the chosen item of a group. Call the result after the choice changes.
 * The edge in front moves faster than the one behind, so it stretches on the way.
 */
export function pill(group: HTMLElement, which = '[aria-pressed=true]') {
  const el = document.createElement('i')
  el.className = 'pill'
  el.setAttribute('aria-hidden', 'true')
  group.append(el)
  let old: number[] | null = null
  const place = (glide = true) => {
    const on = group.querySelector<HTMLElement>(`:scope > ${which}`)
    el.classList.toggle('off', !on)
    if (!on) return void (old = null)
    // A hidden group has no size yet. The observer below calls again once it does.
    if (!group.offsetWidth) return
    const { offsetTop: y, offsetLeft: x, offsetWidth: w, offsetHeight: h } = on
    const now = [y, group.clientWidth - x - w, group.clientHeight - y - h, x]
    if (old?.every((n, k) => n === now[k])) return
    const lead = (a: number, b: number) => (a < b ? ['var(--slow)', 'var(--quick)'] : ['var(--quick)', 'var(--slow)'])
    const [top, bottom] = lead(old?.[0] ?? 0, y), [left, right] = lead(old?.[3] ?? 0, x)
    const jump = !old || !glide
    el.style.transition = jump ? 'none' : ''
    if (!jump) el.style.transitionDuration = [top, right, bottom, left, '0.12s'].join()
    el.style.inset = now.map((n) => `${n}px`).join(' ')
    if (jump) { void el.offsetWidth; el.style.transition = '' }
    old = now
  }
  new ResizeObserver(() => place(false)).observe(group)
  return place
}

/** Slides a panel at the right edge open or shut. `moving` is told when it starts and when it is done. */
export function drawer(box: HTMLElement, moving: (on: boolean) => void) {
  let motion: Animation | undefined
  let was: boolean | undefined
  return (on: boolean) => {
    if (on === was) return
    const first = was === undefined
    was = on
    const before = box.getBoundingClientRect().width
    motion?.cancel()
    box.hidden = false
    box.inert = !on
    const after = on ? box.getBoundingClientRect().width : 0
    const end = () => { box.hidden = !on; box.classList.remove('gliding'); motion?.cancel(); motion = undefined; moving(false) }
    if (first || still()) return end()
    box.classList.add('gliding')
    moving(true)
    motion = box.animate([{ flexBasis: `${before}px` }, { flexBasis: `${after}px` }], { duration: 220, easing: EASE, fill: 'forwards' })
    motion.onfinish = end
  }
}

export interface Row { value: string; label: string; icon?: string; after?: boolean }
interface List { anchor: HTMLElement; label: string; rows: Row[]; value: string; pick: (value: string) => void; typed?: { value: string; unit: string; label: string; pick: (text: string) => boolean }; up?: boolean }

const CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
let close: (() => void) | undefined
let owner: HTMLElement | undefined

/** Opens a list under its button, or over it. Opening it again closes it. */
export function openList({ anchor, label, rows, value, pick, typed, up }: List) {
  const again = owner === anchor
  close?.()
  if (again) return
  const el = document.createElement('div')
  el.className = `list ${up ? 'up' : ''}`
  el.tabIndex = -1
  el.setAttribute('role', typed ? 'dialog' : 'listbox')
  el.setAttribute('aria-label', label)
  const input = document.createElement('input')
  if (typed) {
    const box = document.createElement('label')
    box.className = 'typed'
    input.type = 'text'
    input.value = typed.value
    input.inputMode = 'decimal'
    input.setAttribute('aria-label', typed.label)
    box.append(input, typed.unit)
    el.append(box)
  }
  const group = document.createElement('div')
  group.className = 'rows'
  if (typed) group.setAttribute('role', 'listbox')
  const items = rows.map((r, n) => {
    const row = document.createElement('div')
    row.setAttribute('role', 'option')
    row.setAttribute('aria-selected', String(r.value === value))
    row.className = r.after ? 'after' : ''
    row.innerHTML = r.icon ?? ''
    const text = document.createElement('span')
    text.className = 'grow'
    text.textContent = r.label
    row.append(text)
    if (r.value === value) row.insertAdjacentHTML('beforeend', CHECK)
    row.onpointermove = () => { if (n !== at) go(n) }
    row.onclick = () => done(() => pick(r.value))
    group.append(row)
    return row
  })
  el.append(group)
  document.body.append(el)
  const place = pill(group, '[data-on]')
  let at = -1
  const go = (n: number) => {
    items[at]?.removeAttribute('data-on')
    items[(at = n)]?.setAttribute('data-on', '')
    place()
  }
  if (!typed) go(Math.max(0, rows.findIndex((r) => r.value === value)))

  const a = anchor.getBoundingClientRect()
  el.style.minWidth = `${Math.max(a.width, typed ? 0 : 150)}px`
  const w = el.offsetWidth, t = el.offsetHeight
  el.style.left = `${Math.max(4, Math.min(typed ? a.left + (a.width - w) / 2 : a.left, innerWidth - w - 4))}px`
  el.style.top = `${Math.max(4, up ? a.top - t - 10 : a.bottom + 4)}px`

  const outside = (e: Event) => { if (!el.contains(e.target as Node) && !anchor.contains(e.target as Node)) close?.() }
  const away = () => close?.()
  close = () => {
    close = owner = undefined
    anchor.setAttribute('aria-expanded', 'false')
    removeEventListener('pointerdown', outside, true)
    removeEventListener('blur', away)
    removeEventListener('resize', away)
    el.inert = true
    if (still()) return el.remove()
    el.animate([{}, { opacity: 0, transform: `translateY(${up ? 3 : -3}px)` }], { duration: 110, easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove()
  }
  const done = (run?: () => void) => { close?.(); anchor.focus({ focusVisible: false } as FocusOptions); run?.() }
  owner = anchor
  anchor.setAttribute('aria-expanded', 'true')
  addEventListener('pointerdown', outside, true)
  addEventListener('blur', away)
  addEventListener('resize', away)
  input.oninput = () => go(-1)
  el.onkeydown = (e) => {
    const n = rows.length
    const to = { ArrowDown: (at + 1) % n, ArrowUp: (Math.max(at, 0) - 1 + n) % n, ...(typed ? {} : { Home: 0, End: n - 1 }) }[e.key]
    if (e.key === 'Escape') { e.stopPropagation(); done() }
    else if (to !== undefined) { e.preventDefault(); go(to) }
    else if (e.key === 'Enter' || (e.key === ' ' && !typed)) {
      e.preventDefault()
      if (at >= 0) done(() => pick(rows[at].value))
      else if (typed?.pick(input.value)) done()
    }
  }
  if (typed) input.select()
  else el.focus({ preventScroll: true })
}
