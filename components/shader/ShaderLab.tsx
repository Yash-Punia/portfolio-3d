'use client'

import Link from 'next/link'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'

import type {Shader} from '@/components/console/content'
import {shaderPath} from '@/components/console/routes'
import {useReducedMotion} from '@/components/console/useReducedMotion'
import {build, discard, isBuilt, onGlChange, paint, type Built} from '@/components/shader/gl'
import {
  literal,
  tokens,
  uniformsOf,
  withPreset,
  withUniform,
  type ShaderError,
  type Uniform,
} from '@/components/shader/godot'
import {Scene, type SceneMessage} from '@/components/shader/Scene'
import {backdrop, runsHere, ShaderCanvas, STILL_AT} from '@/components/shader/ShaderCanvas'
import {Icon} from '@/components/reader/Icon'
import {Page} from '@/components/reader/Page'
import {ReaderBar} from '@/components/reader/ReaderBar'

/** How long after the last keystroke the code is compiled. */
const SETTLE_MS = 250

/** How often a turning control may send Godot a new version: each one is compiled. */
const TURN_MS = 80

const hex = (value: number[]) =>
  '#' +
  value
    .slice(0, 3)
    .map((v) =>
      Math.round(Math.min(Math.max(v, 0), 1) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')

/** A picker has no alpha, so a `vec4` keeps the one it had. */
const fromHex = (text: string, was: number[]) => [
  ...[1, 3, 5].map((at) => parseInt(text.slice(at, at + 2), 16) / 255),
  ...was.slice(3),
]

function Control({uniform, onChange}: {uniform: Uniform; onChange: (next: Uniform) => void}) {
  const label = uniform.name.replace(/_/g, ' ')
  if (uniform.kind === 'toggle') {
    return (
      <label>
        {label}
        <output>{uniform.value ? 'on' : 'off'}</output>
        <input
          checked={uniform.value}
          onChange={(event) => onChange({...uniform, value: event.target.checked})}
          type="checkbox"
        />
      </label>
    )
  }
  if (uniform.kind === 'color') {
    return (
      <label>
        {label}
        <output>{hex(uniform.value)}</output>
        <input
          onChange={(event) =>
            onChange({...uniform, value: fromHex(event.target.value, uniform.value)})
          }
          type="color"
          value={hex(uniform.value)}
        />
      </label>
    )
  }
  return (
    <label>
      {label}
      <output>{literal(uniform)}</output>
      <input
        max={uniform.max}
        min={uniform.min}
        onChange={(event) => onChange({...uniform, value: Number(event.target.value)})}
        step={uniform.type === 'int' ? 1 : 'any'}
        type="range"
        value={uniform.value}
      />
    </label>
  )
}

/** The code, coloured. The editor's own text is see-through and lies exactly on top of this. */
function Coloured({code}: {code: string}) {
  return code.split('\n').map((line, i) => (
    <span key={i}>
      {tokens(line).map(({text, kind}, j) =>
        kind ? (
          <span className={`code-${kind}`} key={j}>
            {text}
          </span>
        ) : (
          text
        ),
      )}
      {'\n'}
    </span>
  ))
}

/**
 * One shader's page: its code on the left, and on the right the thing itself
 * with its parameters under it.
 *
 * The code text is the only state. A control rewrites its own line and the
 * controls are read back out of the code, so the two cannot disagree and Copy
 * always copies what is on screen. Edits live in this tab and nowhere else.
 *
 * A 2D shader is drawn here (`gl.ts`) and starts by itself. One with a scene
 * runs in Godot, which is megabytes, so it waits to be asked.
 */
export function ShaderLab({shader, shaders}: {shader: Shader; shaders: Shader[]}) {
  const {code: published, textures, top} = shader
  const live = runsHere(shader)
  const scene = shader.scene?.pack ? shader.scene : null

  const [code, setCode] = useState(published)
  /** `kept`: an earlier version is still on screen behind the error. */
  const [error, setError] = useState<(ShaderError & {kept?: boolean}) | null>(null)
  /** Kept from the last version that compiled, so half-typed code does not take the controls away. */
  const [uniforms, setUniforms] = useState(() => uniformsOf(published))
  const [playing, setPlaying] = useState<boolean | null>(null)
  const isPlaying = !useReducedMotion() ? playing !== false : playing === true
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const copiedFor = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** Counted, so that every press plays the turn again. */
  const [resets, setResets] = useState(0)

  /** The scene: not asked for, loading (with how much has arrived), or up. */
  const [stage, setStage] = useState<'off' | 'loading' | 'on'>('off')
  const [loaded, setLoaded] = useState(0)
  /** What Reset goes back to. A scene's own values are written into it the first time it opens. */
  const [original, setOriginal] = useState(published)
  const canEdit = live || stage === 'on'
  const frame = useRef<HTMLIFrameElement>(null)
  const sent = useRef(published)

  const canvas = useRef<HTMLCanvasElement>(null)
  const built = useRef<Built | null>(null)
  const time = useRef(STILL_AT)

  const draw = useCallback(() => {
    if (canvas.current && built.current) {
      paint(canvas.current, built.current, textures, time.current, top)
    }
  }, [textures, top])

  /** Swaps the new version in only if it compiles: a typo never blanks the picture. */
  const compile = useCallback(
    (next: string) => {
      if (scene) {
        // The answer comes back as a message.
        sent.current = next
        frame.current?.contentWindow?.postMessage({type: 'code', code: next}, '*')
        return
      }
      const result = build(next)
      if (!isBuilt(result)) return setError({...result, kept: built.current !== null})
      if (built.current) discard(built.current)
      built.current = result
      setUniforms(result.uniforms)
      setError(null)
      draw()
    },
    [draw, scene],
  )

  const typing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    if (!live) return
    // Deferred a tick with the same timer an edit uses, so the first build and an early edit cannot race.
    typing.current = setTimeout(() => compile(published), 0)
    const stop = onGlChange(() => {
      const current = built.current
      if (current?.gl.isContextLost()) {
        built.current = null
        setError({
          line: null,
          text: 'That was too much for the graphics card. Reset to start again',
        })
      } else draw()
    })
    window.addEventListener('resize', draw)
    return () => {
      clearTimeout(typing.current)
      stop()
      window.removeEventListener('resize', draw)
      if (built.current) discard(built.current)
      built.current = null
    }
  }, [live, published, compile, draw])

  useEffect(() => {
    if (!live || !isPlaying) return
    let frame = 0
    let last = performance.now()
    function tick(now: number) {
      // A tab left in the background comes back where it was, not minutes on.
      time.current += Math.min((now - last) / 1000, 0.05)
      last = now
      draw()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [live, isPlaying, draw])

  useEffect(() => {
    if (stage !== 'on') return
    frame.current?.contentWindow?.postMessage({type: 'play', on: isPlaying}, '*')
  }, [stage, isPlaying])

  const hear = useCallback(
    (message: SceneMessage) => {
      const say = (data: object) => frame.current?.contentWindow?.postMessage(data, '*')
      switch (message.type) {
        case 'progress':
          return setLoaded(message.all ? message.now / message.all : 0)
        case 'ready':
          return say({
            type: 'open',
            scene: `res://${scene?.path}`,
            shader: `res://${scene?.shader}`,
          })
        case 'opened': {
          // ponytail: a guess at what a phone can draw, until one has been measured.
          if (matchMedia('(pointer: coarse)').matches) say({type: 'blades', share: 0.35})
          const fitted = withPreset(published, message.preset)
          const next = sent.current === published ? fitted : sent.current
          setOriginal(fitted)
          setCode(next)
          setUniforms(uniformsOf(next))
          setStage('on')
          return compile(next)
        }
        case 'ok':
          setUniforms(uniformsOf(sent.current))
          return setError(null)
        case 'error':
          return setError({
            line: message.line,
            text: message.text.replace(/\.$/, ''),
            kept: true,
          })
        case 'failed':
          setStage('off')
          return setError({line: null, text: `The scene could not start: ${message.text}`})
      }
    },
    [scene, published, compile],
  )

  function run() {
    setError(null)
    setLoaded(0)
    setStage('loading')
  }

  function stop() {
    clearTimeout(typing.current)
    // Kept for the next run, so stopping does not lose an edit.
    sent.current = code === original ? published : code
    setError(null)
    setStage('off')
  }

  function edit(next: string) {
    setCode(next)
    clearTimeout(typing.current)
    turned.current = null
    typing.current = setTimeout(() => compile(next), SETTLE_MS)
  }

  const turned = useRef<string | null>(null)

  function turn(next: Uniform) {
    const changed = withUniform(code, next)
    setCode(changed)
    if (scene) {
      if (turned.current === null) {
        clearTimeout(typing.current)
        typing.current = setTimeout(() => {
          if (turned.current !== null) compile(turned.current)
          turned.current = null
        }, TURN_MS)
      }
      turned.current = changed
    }
    const swapped = uniforms.map((uniform) => (uniform.name === next.name ? next : uniform))
    setUniforms(swapped)
    // Same program, new number: nothing to compile.
    if (built.current) built.current.uniforms = swapped
    draw()
  }

  function reset() {
    clearTimeout(typing.current)
    turned.current = null
    setCode(original)
    compile(original)
    setResets(resets + 1)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied('yes')
    } catch {
      setCopied('no')
    }
    clearTimeout(copiedFor.current)
    copiedFor.current = setTimeout(() => setCopied(null), 1600)
  }

  const lines = useMemo(() => code.split('\n').length, [code])

  return (
    <Page>
      <ReaderBar href="/shaders" screen={<ShaderCanvas shader={shader} />}>
        {canEdit ? (
          <>
            <button onClick={() => setPlaying(!isPlaying)} type="button">
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button onClick={reset} type="button">
              <span className={resets ? 'bar-reset' : undefined} key={resets}>
                <Icon name="reset" />
                <span className="bar-word">Reset</span>
              </span>
            </button>
          </>
        ) : null}
        {stage !== 'off' ? (
          <button onClick={stop} type="button">
            Stop
          </button>
        ) : null}
        <button className="bar-copy" data-copied={copied} onClick={copy} type="button">
          <Icon name="copy" />
          <Icon name="check" />
          <Icon name="cross" />
          <span aria-live="polite" className="bar-word">
            {copied === 'yes' ? 'Copied' : copied === 'no' ? 'Copying is blocked' : 'Copy code'}
          </span>
        </button>
      </ReaderBar>
      <p className="sr-only" role="status">
        {resets ? <span key={resets}>Code reset</span> : null}
      </p>

      <main className="lab">
        <div className="lab-code">
          <h1>{shader.title}</h1>
          {shader.summary ? <p className="lab-summary">{shader.summary}</p> : null}
          <div className="editor">
            <pre aria-hidden className="editor-lines">
              {Array.from({length: lines}, (_, i) => (
                <span className={error?.line === i + 1 ? 'bad' : undefined} key={i}>
                  {i + 1}
                  {'\n'}
                </span>
              ))}
            </pre>
            <div className="editor-text">
              <pre aria-hidden>
                <Coloured code={code} />
              </pre>
              <textarea
                aria-describedby={canEdit ? 'editor-help' : undefined}
                aria-label="Shader code"
                autoCapitalize="off"
                autoComplete="off"
                onChange={(event) => edit(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') event.currentTarget.blur()
                  if (event.key !== 'Tab' || event.shiftKey || !canEdit) return
                  event.preventDefault()
                  // Deprecated, and still the only insert that the browser's own undo can take back.
                  document.execCommand('insertText', false, '\t')
                }}
                readOnly={!canEdit}
                spellCheck={false}
                value={code}
                wrap="off"
              />
            </div>
          </div>
          {canEdit ? (
            <p className="sr-only" id="editor-help">
              The shader updates as you type. Tab indents. Escape leaves the editor.
            </p>
          ) : null}
        </div>

        <div className="lab-view">
          <div className="lab-frame">
            {live ? (
              <canvas
                aria-label={`${shader.title}, running`}
                ref={canvas}
                role="img"
                style={{background: backdrop(shader)}}
              />
            ) : (
              <ShaderCanvas shader={shader} />
            )}
            {scene && stage !== 'off' ? (
              <Scene frame={frame} onMessage={hear} scene={scene} title={shader.title} />
            ) : null}
            {scene && stage === 'off' ? (
              <button className="lab-run" onClick={run} type="button">
                Run it live
              </button>
            ) : null}
            {stage === 'loading' ? (
              <progress aria-label="Loading the scene" className="lab-loading" value={loaded} />
            ) : null}
            <p className="lab-error" hidden={!error} role="status">
              {error
                ? `${error.line ? `Line ${error.line}: ` : ''}${error.text}.${error.kept ? ' Still showing the last version that worked.' : ''}`
                : null}
            </p>
          </div>
          {canEdit && uniforms.length > 0 ? (
            <div aria-label="Parameters" className="lab-controls" role="group">
              {uniforms.map((uniform) => (
                <Control key={uniform.name} onChange={turn} uniform={uniform} />
              ))}
            </div>
          ) : null}
          {shaders.length > 1 ? (
            <nav aria-label="All shaders" className="lab-strip">
              {shaders.map((other) => (
                <Link
                  aria-current={other._id === shader._id ? 'page' : undefined}
                  aria-label={other.title ?? undefined}
                  href={shaderPath(other)}
                  key={other._id}
                >
                  <ShaderCanvas shader={other} />
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
      </main>
    </Page>
  )
}
