'use client'

import {useEffect, useRef, type CSSProperties} from 'react'

import type {Shader} from '@/components/console/content'
import {useReducedMotion} from '@/components/console/useReducedMotion'
import {build, discard, isBuilt, onGlChange, paint, type Built} from '@/components/shader/gl'
import {isLive} from '@/components/shader/godot'

/** The moment a still is taken at: most effects have not got going at zero. */
export const STILL_AT = 3

/** Drawn by the Lab's own renderer: a 2D shader with no scene of its own. */
export const runsHere = (shader: Shader) => !shader.scene && isLive(shader.code)

/**
 * What stands behind a shader's canvas: its picture, if it has one. The canvas
 * is see-through until it draws, so code that cannot be compiled shows this.
 */
export function backdrop(shader: Shader): string {
  if (!shader.cover) return '#050505'
  const url = `/_next/image?url=${encodeURIComponent(shader.cover)}&w=640&q=75`
  return `#050505 url("${url}") center / cover`
}

/**
 * A shader, to look at. A still unless `live`: only the chosen one ever moves,
 * so a grid costs one frame each. One that cannot run here shows its picture.
 */
export function ShaderCanvas({
  shader,
  live = false,
  style,
}: {
  shader: Shader
  live?: boolean
  style?: CSSProperties
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const still = useReducedMotion() || !live
  const {code, textures, top} = shader
  const runs = runsHere(shader)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !runs) return
    let built: Built | null = null
    let frame = 0
    const from = performance.now()

    function draw(now = from) {
      if (!canvas || !built) return
      // Under an open page the console is hidden, not gone: wait there without drawing.
      const shown = still || canvas.checkVisibility({visibilityProperty: true})
      const time = STILL_AT + (now - from) / 1000
      if (shown && !paint(canvas, built, textures, time, top)) return
      if (!still) frame = requestAnimationFrame(draw)
    }

    const result = build(code)
    if (isBuilt(result)) built = result
    draw()
    const stop = onGlChange(() => {
      if (still) draw()
    })
    return () => {
      stop()
      cancelAnimationFrame(frame)
      if (built) discard(built)
    }
  }, [code, textures, top, runs, still])

  const fill: CSSProperties = {
    display: 'block',
    background: backdrop(shader),
    // `globals.css` keeps touches for the 3D canvas. A swipe on this one is a scroll.
    touchAction: 'auto',
    ...style,
  }
  return runs ? <canvas aria-hidden ref={ref} style={fill} /> : <div style={fill} />
}
