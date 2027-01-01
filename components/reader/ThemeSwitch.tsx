'use client'

import {useSyncExternalStore} from 'react'

/** Read back before the first paint by the script in `app/layout.tsx`. */
const KEY = 'reading'
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const isLight = () => document.documentElement.dataset.reading === 'light'

/** Dark or light, for posts. Dark first, because it is the console's own screen; the choice is kept. */
export function ThemeSwitch() {
  const light = useSyncExternalStore(subscribe, isLight, () => false)

  function toggle() {
    const next = !light
    if (next) document.documentElement.dataset.reading = 'light'
    else delete document.documentElement.dataset.reading
    try {
      localStorage.setItem(KEY, next ? 'light' : 'dark')
    } catch {
      // Storage can be blocked. The switch still works for this visit.
    }
    for (const listener of listeners) listener()
  }

  return (
    <button onClick={toggle} type="button">
      {light ? 'Dark' : 'Light'}
    </button>
  )
}
