/// <reference types="react/canary" />
import {ViewTransition, type ReactNode} from 'react'

/**
 * A page that opens over the console. It shares its transition's name with the
 * glass (`reader.css`), so the browser grows one into the other.
 */
export function Page({themed = false, children}: {themed?: boolean; children: ReactNode}) {
  return (
    <ViewTransition name="sheet">
      <div className="reader" data-themed={themed ? '' : undefined}>
        {children}
      </div>
    </ViewTransition>
  )
}
