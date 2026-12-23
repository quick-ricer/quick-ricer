import { X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { command, keyLabel } from './actions'
import { Pill, useGhost } from './motion'
import { set } from './store'

export type Item = { label: string; keys?: string; off?: boolean; run: () => void } | 'line'
export const item = (id: string, label?: string): Item => {
  const c = command(id)
  return { label: label ?? c.title, keys: c.keys, off: c.off?.(), run: c.run }
}

/** A menu at a point. Closes on any click outside, Escape, or after a choice. */
export function Popup({ at, items, close }: { at: { x: number; y: number }; items: Item[]; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState(at)
  useGhost(ref, { transform: 'translateY(-3px)' }, 110)
  useLayoutEffect(() => {
    // Moving along the menu bar swaps menus at once.
    const last = document.querySelector('.ghost[role=menu]')
    if (last) { last.remove(); ref.current!.style.animation = 'none' }
  }, [])
  useLayoutEffect(() => {
    const box = ref.current!.getBoundingClientRect()
    setPos({ x: Math.max(4, Math.min(at.x, innerWidth - box.width - 4)), y: Math.max(4, Math.min(at.y, innerHeight - box.height - 4)) })
  }, [at.x, at.y])
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    ref.current!.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ focusVisible: false } as FocusOptions)
    const down = (e: Event) => { if (!ref.current?.contains(e.target as Node)) close() }
    addEventListener('pointerdown', down, true)
    addEventListener('blur', close)
    return () => {
      removeEventListener('pointerdown', down, true)
      removeEventListener('blur', close)
      if (document.activeElement === document.body) before?.focus?.()
    }
  }, [])
  return (
    <div ref={ref} className="pop" role="menu" style={{ left: pos.x, top: pos.y }} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        const all = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')]
        const at = all.indexOf(document.activeElement as HTMLElement)
        if (e.key === 'Escape') { e.stopPropagation(); close() }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus() }
      }}>
      {items.map((it, n) => it === 'line' ? <hr key={n} /> : (
        <button key={n} role="menuitem" disabled={it.off} onClick={() => { close(); it.run() }}>
          <span>{it.label}</span>{it.keys && <kbd>{keyLabel(it.keys)}</kbd>}
        </button>
      ))}
    </div>
  )
}

export function Dialog({ title, children, footer, className = '' }: { title?: string; children: ReactNode; footer?: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  useGhost(veil, { transform: 'translateY(6px) scale(0.985)' }, 140)
  const close = () => set({ dialog: null })
  // Read while rendering, before an input in here takes the focus.
  const [before] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => {
    if (!ref.current!.contains(document.activeElement)) (ref.current!.querySelector<HTMLElement>('[autofocus], section input:not([role=switch])') ?? ref.current!).focus()
    return () => { if (document.activeElement === document.body) before?.focus?.() }
  }, [])
  return (
    <div ref={veil} className="veil" onPointerDown={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close() }
      if (e.key !== 'Tab') return
      const all = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, a')]
      const edge = e.shiftKey ? all[0] : all[all.length - 1]
      if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])?.focus() }
    }}>
      <div ref={ref} className={`dlg ${className}`} role="dialog" aria-modal="true" aria-label={title ?? 'Command palette'} tabIndex={-1}>
        {title && <header><h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><X size={15} /></button></header>}
        {children}
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  )
}

export function Drag({ dir, onMove, label }: { dir: 'v' | 'h'; onMove: (e: PointerEvent) => void; label: string }) {
  const [on, setOn] = useState(false)
  return (
    <div className={`drag ${dir} ${on ? 'on' : ''}`} role="separator" aria-label={label} aria-orientation={dir === 'v' ? 'vertical' : 'horizontal'}
      onPointerDown={(e) => {
        e.preventDefault()
        setOn(true)
        document.body.classList.add('dragging')
        const move = (ev: PointerEvent) => onMove(ev)
        const up = () => { setOn(false); document.body.classList.remove('dragging'); removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
        addEventListener('pointermove', move)
        addEventListener('pointerup', up)
      }} />
  )
}

export const Seg = <T extends string>({ value, options, onChange, label }: { value: T; options: [T, ReactNode, string?][]; onChange: (v: T) => void; label: string }) => (
  <div className="seg" role="group" aria-label={label}>
    {options.map(([v, text, title]) => <button key={v} aria-pressed={v === value} aria-label={title} title={title} onClick={() => onChange(v)}>{text}</button>)}
    <Pill at={value} />
  </div>
)

export const Switch = ({ on, onChange, label, off }: { on: boolean; onChange: (v: boolean) => void; label: string; off?: boolean }) => (
  <input type="checkbox" role="switch" className="sw" aria-label={label} checked={on} disabled={off} onChange={(e) => onChange(e.target.checked)} />
)
