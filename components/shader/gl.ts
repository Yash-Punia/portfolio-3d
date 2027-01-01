import {
  readError,
  samplersOf,
  toGlsl,
  uniformsOf,
  type Sampler,
  type ShaderError,
  type Uniform,
} from '@/components/shader/godot'

/**
 * The one WebGL context every shader is drawn with.
 *
 * A browser keeps only a handful of contexts alive, and the console holds one
 * already, so a grid of shaders cannot each have their own. This one draws off
 * the page and the result is copied into whichever 2D canvas asked. Being off
 * the page also keeps its `webglcontextlost` away from the console, which
 * treats one as the end of 3D (`console/webgl.tsx`).
 */
export interface Texture {
  name: string | null
  url: string | null
}

export interface Built {
  gl: WebGL2RenderingContext
  program: WebGLProgram
  uniforms: Uniform[]
  samplers: Sampler[]
}

interface Context {
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  /** Stands in for a texture that is missing or still loading, as Godot's default does. */
  white: WebGLTexture
  images: Map<string, WebGLTexture>
}

let context: Context | null = null
const listeners = new Set<() => void>()

/** Told when a texture arrives or the context is lost: a still has to be drawn again. */
export function onGlChange(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const changed = () => listeners.forEach((listener) => listener())

function open(): Context | null {
  if (context) return context
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', {preserveDrawingBuffer: true})
  const white = gl?.createTexture()
  if (!gl || !white) return null

  // A visitor can type a loop the GPU gives up on. The next build opens a fresh context.
  canvas.addEventListener('webglcontextlost', () => {
    context = null
    changed()
  })

  gl.bindTexture(gl.TEXTURE_2D, white)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([255, 255, 255, 255]),
  )
  // One triangle that covers the canvas.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  context = {canvas, gl, white, images: new Map()}
  return context
}

function textureFor({gl, white, images}: Context, url: string): WebGLTexture {
  const known = images.get(url)
  if (known) return known
  images.set(url, white)

  const image = new Image()
  image.onload = () => {
    const texture = gl.createTexture()
    if (!texture) return
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    images.set(url, texture)
    changed()
  }
  image.src = url
  return white
}

const VERTEX = `#version 300 es
layout(location = 0) in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`

/** Compiles, and says why not when it cannot. */
export function build(code: string): Built | ShaderError {
  const gl = open()?.gl
  if (!gl) return {line: null, text: 'This browser cannot run WebGL 2'}

  const program = gl.createProgram()
  const [vertex, fragment] = (
    [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, toGlsl(code)],
    ] as const
  ).map(([type, source]) => {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    return shader
  })
  gl.linkProgram(program)

  const linked = gl.getProgramParameter(program, gl.LINK_STATUS)
  const log = linked
    ? ''
    : (fragment && gl.getShaderInfoLog(fragment)) || gl.getProgramInfoLog(program) || ''
  if (vertex) gl.deleteShader(vertex)
  if (fragment) gl.deleteShader(fragment)
  if (!linked) {
    gl.deleteProgram(program)
    return readError(log)
  }
  return {gl, program, uniforms: uniformsOf(code), samplers: samplersOf(code)}
}

export function isBuilt(result: Built | ShaderError): result is Built {
  return 'program' in result
}

export function discard(built: Built) {
  built.gl.deleteProgram(built.program)
}

/** A square no bigger than this, however large the screen: past it only the GPU notices. */
const MAX_PX = 1100

/** Draws one frame into `target`. False when `built` belongs to a context that has been lost. */
export function paint(
  target: HTMLCanvasElement,
  built: Built,
  textures: Texture[],
  time: number,
  /** How far down the picture the shader starts, 0 to 1. */
  top: number,
): boolean {
  if (!context || context.gl !== built.gl) return false
  const {canvas, gl, white} = context
  const {program} = built
  const px = Math.min(
    MAX_PX,
    Math.round((target.clientWidth || 60) * Math.min(devicePixelRatio, 2)),
  )
  if (canvas.width !== px) canvas.width = canvas.height = px
  if (target.width !== px || target.height !== px) target.width = target.height = px

  const at = (name: string) => gl.getUniformLocation(program, name)
  gl.viewport(0, 0, px, px)
  gl.useProgram(program)
  gl.uniform1f(at('TIME'), time)
  gl.uniform2f(at('_size'), px, px)
  gl.uniform1f(at('_top'), top)

  for (const uniform of built.uniforms) {
    const where = at(uniform.name)
    if (uniform.kind === 'toggle') gl.uniform1i(where, uniform.value ? 1 : 0)
    else if (uniform.kind === 'color') {
      if (uniform.type === 'vec3') gl.uniform3fv(where, uniform.value)
      else gl.uniform4fv(where, uniform.value)
    } else if (uniform.type === 'int') gl.uniform1i(where, Math.round(uniform.value))
    else gl.uniform1f(where, uniform.value)
  }

  const sprite: Sampler = {name: 'TEXTURE', filter: 'mipmap', isScreen: false}
  for (const [unit, {name, filter}] of [sprite, ...built.samplers].entries()) {
    const url = textures.find((texture) => texture.name === name)?.url
    const image = url ? textureFor(context, url) : white
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, image)
    // The picture is shared between shaders, so how it is read is set on every draw.
    const smooth = filter === 'nearest' ? gl.NEAREST : gl.LINEAR
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth)
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      filter === 'mipmap' ? gl.LINEAR_MIPMAP_LINEAR : smooth,
    )
    gl.uniform1i(at(name), unit)
  }

  gl.drawArrays(gl.TRIANGLES, 0, 3)
  target.getContext('2d')?.drawImage(canvas, 0, 0)
  return true
}
