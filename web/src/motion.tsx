import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'

export const EASE = 'cubic-bezier(0.25, 0.7, 0.2, 1)'
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

let turning = false

/** Tells the preview it can draw at its new size. */
const settle = (el: HTMLElement) => {
  el.classList.remove('gliding')
  dispatchEvent(new Event('glided'))
}

/**
 * Glides a flex item to its new size whenever `open` or `step` changes. It can turn around halfway.
 * Returns whether its content is still needed, which is until it has finished closing.
 */
export function useGlide(ref: RefObject<HTMLElement | null>, side: 'width' | 'height', open: boolean, { step = '', shut = 0, done }: { step?: string; shut?: number; done?: () => void } = {}): boolean {
  const [kept, setKept] = useState(open)
  const motion = useRef<Animation | null>(null)
  const last = useRef(`${open}${step}`)
  const finished = useRef(done)
  finished.current = done
  // Read before React applies this render, so it is the size on screen now.
  const before = ref.current?.getBoundingClientRect()[side] ?? 0

  useLayoutEffect(() => {
    const el = ref.current!
    if (last.current === `${open}${step}`) return
    last.current = `${open}${step}`
    motion.current?.cancel()
    setKept(true)
    const after = open ? el.getBoundingClientRect()[side] : shut
    const end = () => {
      if (open) settle(el)
      setKept(open)
      finished.current?.()
    }
    if (still() || Math.abs(after - before) < 1) return end()
    el.classList.add('gliding')
    const move = (motion.current = el.animate([{ flexBasis: `${before}px` }, { flexBasis: `${after}px` }], { duration: 240, easing: EASE, fill: 'forwards' }))
    move.onfinish = end
  }, [open, step])
  // Let go only once the content is gone, or it would show at full size for a frame.
  useLayoutEffect(() => {
    if (motion.current?.playState !== 'finished') return
    motion.current.cancel()
    settle(ref.current!)
  }, [kept])
  useLayoutEffect(() => () => motion.current?.cancel(), [])
  return open || kept
}

/** A panel at the edge of the window. `from` is the edge it slides out of. */
export function Slide({ open, from, children }: { open: boolean; from: 'left' | 'right' | 'bottom'; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const kept = useGlide(ref, from === 'bottom' ? 'height' : 'width', open)
  return <div ref={ref} className={`glide from-${from}`} inert={!open}>{kept && children}</div>
}

/**
 * Leaves a copy behind that fades out when the element goes away. React removes the real one at once,
 * so focus and keys never wait for the animation. With `pin` the copy takes up no room.
 */
export function useGhost(ref: RefObject<HTMLElement | null>, frame: Keyframe = {}, ms = 130, pin = false) {
  useLayoutEffect(() => {
    const el = ref.current!
    return () => {
      if (still() || turning || !el.isConnected) return
      const ghost = el.cloneNode(true) as HTMLElement
      const now = getComputedStyle(el).opacity
      ghost.inert = true
      ghost.classList.add('ghost')
      ghost.classList.remove('on')
      for (const name of ['aria-selected', 'aria-pressed']) ghost.removeAttribute(name)
      if (pin) Object.assign(ghost.style, { position: 'absolute', left: `${el.offsetLeft}px`, top: `${el.offsetTop}px`, width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px` })
      ghost.setAttribute('aria-hidden', 'true')
      for (const x of [ghost, ...ghost.querySelectorAll('[id]')]) x.removeAttribute('id')
      const copies = ghost.querySelectorAll('*')
      const scrolled = [...el.querySelectorAll('*')].map((x) => x.scrollTop)
      const chosen = [...el.querySelectorAll('select')].map((x) => x.value)
      el.after(ghost)
      scrolled.forEach((top, n) => { if (top) copies[n].scrollTop = top })
      ghost.querySelectorAll('select').forEach((x, n) => { x.value = chosen[n] })
      const away = { duration: ms, easing: 'ease-out', fill: 'forwards' } as const
      ;(ghost.querySelector('.dlg') ?? ghost).animate([{}, frame], away)
      ghost.animate([{ opacity: now }, { opacity: 0 }], away).onfinish = () => ghost.remove()
    }
  }, [])
}

/** A box that fades out when it goes away. */
export function Fading({ children, ...rest }: HTMLAttributes<HTMLDivElement> & { style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  useGhost(ref, {}, 200)
  return <div ref={ref} {...rest}>{children}</div>
}

/** Moves to another page of the app with a crossfade. The change itself runs just before the next frame. */
export function turn(change: () => void) {
  if (turning || still() || document.hidden || !document.startViewTransition) return change()
  const move = document.startViewTransition(() => {
    turning = true
    try { flushSync(change) } finally { turning = false }
  })
  // A second turn right after this one cuts it short, which is fine.
  move.ready.catch(() => {})
  return move
}

/** The same, with a library card growing into the page of its widget, or shrinking back. */
export function turnCard(id: string, change: () => void) {
  const card = () => [...document.querySelectorAll<HTMLElement>(`[data-widget="${id}"]`)].findLast((x) => x.checkVisibility())
  const name = (el: HTMLElement | undefined, to: string) => { if (el) el.style.viewTransitionName = to }
  const from = document.querySelector('.stage2') ? undefined : card()
  let into: HTMLElement | undefined
  name(from, 'widget')
  const move = turn(() => {
    flushSync(change)
    name(from, '')
    if (!from) name((into = card()), 'widget')
  })
  if (move) move.finished.finally(() => name(into, ''))
  else [from, into].forEach((x) => name(x, ''))
}

/**
 * The highlight behind the selected item of a group. It goes last in the group and moves when `at` changes.
 * `on` finds the item, when it isn't simply the pressed or selected one.
 * The edge in front moves faster than the one behind, so it stretches on the way.
 */
export const Pill = memo(function Pill({ at, as: Tag = 'i', on: which = ':is([aria-pressed=true], [aria-selected=true])' }: { at: string | number; as?: 'i' | 'li'; on?: string }) {
  const ref = useRef<HTMLElement>(null)
  const spot = useRef<number[] | null>(null)
  const place = (glide: boolean) => {
    const el = ref.current!, group = el.parentElement!
    const on = group.querySelector<HTMLElement>(`:scope > ${which}`)
    el.classList.toggle('off', !on)
    const old = spot.current
    if (!on) return void (spot.current = null)
    const { offsetTop: y, offsetLeft: x, offsetWidth: w, offsetHeight: h } = on
    const now = (spot.current = [y, group.clientWidth - x - w, group.clientHeight - y - h, x])
    if (old?.every((n, k) => n === now[k])) return
    const lead = (a: number, b: number) => (a < b ? ['var(--slow)', 'var(--quick)'] : ['var(--quick)', 'var(--slow)'])
    const [top, bottom] = lead(old?.[0] ?? 0, y), [left, right] = lead(old?.[3] ?? 0, x)
    el.style.transition = old && glide ? '' : 'none'
    if (old && glide) el.style.transitionDuration = [top, right, bottom, left, '0.12s'].join()
    el.style.inset = now.map((n) => `${n}px`).join(' ')
    if (!old || !glide) { void el.offsetWidth; el.style.transition = '' }
  }
  useLayoutEffect(() => place(true), [at])
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => place(false))
    watch.observe(ref.current!.parentElement!)
    return () => watch.disconnect()
  }, [])
  return <Tag ref={ref as RefObject<never>} className="pill" role="presentation" aria-hidden />
})
