'use client'

import {useEffect, type RefObject} from 'react'

import type {Shader} from '@/components/console/content'

/** The engine every pack runs in. Its version must match `lab.yml`'s in the shader repo. */
const ENGINE = '/godot/4.8/index.html'

/** What the runner in the pack says back (`web/runner.gd` in the shader repo). */
export type SceneMessage =
  | {type: 'progress'; now: number; all: number}
  | {type: 'ready'}
  /** `preset`: values the scene gives the shader in place of the code's own. */
  | {type: 'opened'; preset: Record<string, string>; materials: number}
  | {type: 'ok'}
  | {type: 'error'; line: number; text: string}
  | {type: 'failed'; text: string}
  | {type: 'stats'; fps: number}

/**
 * A shader's own Godot scene, running.
 *
 * Sandboxed: what a visitor types runs in there, and it cannot reach the site.
 * Taking this off the page is what stops it, even when a typed loop has hung it.
 */
export function Scene({
  scene,
  title,
  frame,
  onMessage,
}: {
  scene: NonNullable<Shader['scene']>
  title: string
  frame: RefObject<HTMLIFrameElement | null>
  onMessage: (message: SceneMessage) => void
}) {
  useEffect(() => {
    function listen({source, data}: MessageEvent) {
      if (source && source === frame.current?.contentWindow && data?.lab) onMessage(data.lab)
    }
    window.addEventListener('message', listen)
    return () => window.removeEventListener('message', listen)
  }, [frame, onMessage])

  return (
    <iframe
      ref={frame}
      sandbox="allow-scripts"
      src={`${ENGINE}?pack=${encodeURIComponent(scene.pack ?? '')}&size=${scene.size}`}
      // Nothing in it to use: a click or a swipe belongs to the page.
      tabIndex={-1}
      title={`${title}, running`}
    />
  )
}
