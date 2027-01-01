'use client'

import {useRef, useState} from 'react'

/**
 * A web build inside a post. Nothing of it is fetched until Run: a Bevy build
 * is megabytes, and most readers came for the words. Stop takes the frame away
 * again, which is the only way to be sure it has stopped using the GPU.
 *
 * Builds live in `public/simulations/`, the one place allowed to run
 * WebAssembly (`next.config.ts`).
 */
export function Simulation({
  title,
  path,
  poster,
  caption,
}: {
  title: string
  path: string
  poster?: string
  caption?: string | null
}) {
  const [running, setRunning] = useState(false)
  const frame = useRef<HTMLDivElement>(null)

  return (
    <figure>
      <div className="sim" ref={frame} style={poster ? {backgroundImage: `url(${poster})`} : {}}>
        {running ? (
          <iframe
            allow="fullscreen"
            onLoad={(e) => e.currentTarget.focus()}
            src={path}
            title={title}
          />
        ) : (
          <button onClick={() => setRunning(true)} type="button">
            Run {title}
          </button>
        )}
      </div>
      {running ? (
        <div className="sim-actions">
          <button onClick={() => void frame.current?.requestFullscreen?.()} type="button">
            Full screen
          </button>
          <button onClick={() => setRunning(false)} type="button">
            Stop
          </button>
        </div>
      ) : null}
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  )
}
