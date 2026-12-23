import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as Press } from 'react'
import { flushSync } from 'react-dom'
import { editors } from './editor'
import { EASE, Pill, still, useGhost } from './motion'
import { basename, closeTabs, fail, isDirty, open, orderTabs, toast, useStore } from './store'
import { Popup } from './ui'

const moved = (list: string[], path: string, to: number) => {
  const rest = list.filter((t) => t !== path)
  rest.splice(to, 0, path)
  return rest
}
/** How far an element is drawn from where it is laid out. */
const shift = (el: HTMLElement) => new DOMMatrix(getComputedStyle(el).transform).m41
const middle = (el: HTMLElement) => el.offsetLeft + el.offsetWidth / 2

interface Hold { path: string; grab: number; start: number; x: number; moving: boolean }

export function Tabs() {
  const p = useStore((s) => s.project)!
  const problems = useStore((s) => s.problems)
  const [menu, setMenu] = useState<{ x: number; y: number; path: string } | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  // While a tab is dragged the new order lives here. It is saved when the tab is dropped.
  const [order, setOrder] = useState<string[] | null>(null)
  const [lifted, setLifted] = useState('')
  const hold = useRef<Hold | null>(null)
  const tabs = order && order.length === p.tabs.length ? order : p.tabs
  const latest = useRef(tabs)
  latest.current = tabs
  const all = () => [...bar.current!.querySelectorAll<HTMLElement>(':scope > [data-tab]:not(.ghost)')]
  const find = (path: string) => all().find((el) => el.dataset.tab === path)

  // Every tab that ends up somewhere else slides there, and new ones open up.
  const spots = useRef({ project: '', at: new Map<string, number>() })
  useLayoutEffect(() => {
    const old = spots.current
    const at = new Map<string, number>()
    for (const el of all()) {
      const path = el.dataset.tab!, x = el.offsetLeft, before = old.at.get(path)
      at.set(path, x)
      if (old.project !== p.id || still() || (hold.current?.moving && hold.current.path === path)) continue
      if (before === undefined) el.animate([{ opacity: 0, clipPath: 'inset(0 100% 0 0)' }, { opacity: 1, clipPath: 'inset(0)' }], { duration: 200, easing: EASE })
      else if (before !== x) {
        const from = before + shift(el) - x
        el.getAnimations().forEach((a) => a.id === 'slide' && a.cancel())
        el.animate([{ transform: `translateX(${from}px)` }, { transform: 'none' }], { id: 'slide', duration: 220, easing: EASE })
      }
    }
    spots.current = { project: p.id, at }
  }, [tabs.join('\n'), p.id])
  useEffect(() => { find(p.active)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: still() ? 'auto' : 'smooth' }) }, [p.active])

  const follow = () => {
    const h = hold.current, strip = bar.current, el = h?.moving && find(h.path)
    if (!h || !strip || !el) return
    const box = strip.getBoundingClientRect()
    const edge = h.x < box.left + 28 ? -1 : h.x > box.right - 28 ? 1 : 0
    if (edge) strip.scrollLeft += edge * 7
    const list = all(), last = list[list.length - 1]
    const left = Math.max(0, Math.min(last.offsetLeft + last.offsetWidth - el.offsetWidth, h.x - box.left + strip.scrollLeft - h.grab))
    // A neighbor makes room once the leading edge has passed its middle.
    const now = list.indexOf(el)
    let to = now
    while (to < list.length - 1 && left + el.offsetWidth > middle(list[to + 1])) to++
    if (to === now) while (to > 0 && left < middle(list[to - 1])) to--
    if (to !== now) flushSync(() => setOrder(moved(latest.current, h.path, to)))
    el.style.transform = `translateX(${left - el.offsetLeft}px)`
    requestAnimationFrame(follow)
  }

  const press = (e: Press<HTMLElement>, path: string) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.x')) return
    open(path)
    if (e.pointerType === 'touch') return
    const el = e.currentTarget
    el.getAnimations().forEach((a) => a.id === 'drop' && a.finish())
    const h: Hold = (hold.current = { path, grab: e.clientX - el.getBoundingClientRect().left, start: e.clientX, x: e.clientX, moving: false })
    const move = (ev: PointerEvent) => {
      h.x = ev.clientX
      if (h.moving || Math.abs(h.x - h.start) < 5) return
      h.moving = true
      document.body.classList.add('dragging')
      flushSync(() => { setLifted(path); setOrder(latest.current) })
      requestAnimationFrame(follow)
    }
    const end = (keep: boolean) => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', stop)
      removeEventListener('blur', stop)
      removeEventListener('keydown', key, true)
      hold.current = null
      if (!h.moving) return
      document.body.classList.remove('dragging')
      const tab = find(path)
      const x = tab ? tab.offsetLeft + shift(tab) : 0
      if (tab) tab.style.transform = ''
      // Where it is laid out may change once more, if the move was called off.
      flushSync(() => { if (keep) orderTabs(latest.current); setOrder(null) })
      const settled = () => { if (!hold.current) setLifted('') }
      if (!tab || still()) return settled()
      tab.getAnimations().forEach((a) => a.id === 'slide' && a.cancel())
      tab.animate([{ transform: `translateX(${x - tab.offsetLeft}px)` }, { transform: 'none' }], { id: 'drop', duration: 180, easing: EASE }).onfinish = settled
    }
    const up = () => end(true)
    const stop = () => end(false)
    const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && h.moving) { ev.preventDefault(); ev.stopPropagation(); stop() } }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', stop)
    addEventListener('blur', stop)
    addEventListener('keydown', key, true)
  }

  const keys = (e: React.KeyboardEvent, path: string) => {
    if (e.target !== e.currentTarget) return
    const at = tabs.indexOf(path)
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(path); editors.view?.focus() }
    if (e.key === 'Delete') closeTabs([path])
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const to = at + step
    if (!step || to < 0 || to >= tabs.length) return
    e.preventDefault()
    if (e.shiftKey) orderTabs(moved(tabs, path, to))
    else { flushSync(() => open(tabs[to])); find(tabs[to])?.focus() }
  }

  const same = (path: string) => tabs.filter((t) => basename(t) === basename(path)).length > 1
  const shift1 = (path: string, by: number) => ({ label: by < 0 ? 'Move left' : 'Move right', off: !tabs[tabs.indexOf(path) + by], run: () => orderTabs(moved(tabs, path, tabs.indexOf(path) + by)) })
  return (
    <div ref={bar} className={`tabs ${lifted ? 'sorting' : ''}`} role="tablist" aria-label="Open files" onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY }}>
      {tabs.map((path) => (
        <Tab key={path} path={path} on={path === p.active} bad={problems.some((x) => x.path === path)} dirty={isDirty(p, path)} lifted={lifted === path} folder={same(path) ? (path.split('/').slice(-2, -1)[0] ?? '') : ''}
          press={press} keys={keys} menu={(x, y) => setMenu({ x, y, path })} />
      ))}
      <Pill at={`${p.active}\n${tabs.join('\n')}`} />
      {menu && <Popup at={menu} close={() => setMenu(null)} items={[
        { label: 'Close', keys: 'Alt+W', run: () => closeTabs([menu.path]) }, { label: 'Close others', off: tabs.length < 2, run: () => closeTabs(tabs.filter((t) => t !== menu.path)) }, { label: 'Close saved', run: () => closeTabs(tabs.filter((t) => !isDirty(p, t))) }, { label: 'Close all', run: () => closeTabs(tabs) }, 'line',
        shift1(menu.path, -1), shift1(menu.path, 1), 'line',
        { label: 'Copy path', run: () => navigator.clipboard.writeText(menu.path).then(() => toast('Copied the path'), fail) }]} />}
    </div>
  )
}

function Tab({ path, on, bad, dirty, lifted, folder, press, keys, menu }: {
  path: string; on: boolean; bad: boolean; dirty: boolean; lifted: boolean; folder: string
  press: (e: Press<HTMLElement>, path: string) => void; keys: (e: React.KeyboardEvent, path: string) => void; menu: (x: number, y: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useGhost(ref, { transform: 'scale(0.94)' }, 120, true)
  return (
    <div ref={ref} data-tab={path} role="tab" tabIndex={on ? 0 : -1} aria-selected={on} title={path} className={`tab ${on ? 'on' : ''} ${bad ? 'bad' : ''} ${lifted ? 'lifted' : ''}`}
      onPointerDown={(e) => press(e, path)} onClick={() => { open(path); editors.view?.focus() }} onKeyDown={(e) => keys(e, path)} onAuxClick={(e) => e.button === 1 && closeTabs([path])} onContextMenu={(e) => { e.preventDefault(); menu(e.clientX, e.clientY) }}>
      <span>{basename(path)}{folder && <span className="mut"> {folder}</span>}</span>
      <button className={`x ${dirty ? 'dirty' : ''}`} tabIndex={on ? 0 : -1} aria-label={`Close ${basename(path)}`} onClick={(e) => { e.stopPropagation(); closeTabs([path]) }}>{dirty && <span className="dot" />}<X size={12} /></button>
    </div>
  )
}
