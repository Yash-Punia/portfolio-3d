/**
 * Godot's shading language, as far as the Lab runs it.
 *
 * A `canvas_item` shader's `fragment()` is GLSL with different names around it,
 * so it is wrapped rather than parsed: Godot's built-ins are defined ahead of
 * it, its uniform hints are stripped, and the text is otherwise compiled as
 * written. Line numbers survive, which is what lets an error name its line.
 *
 * Pure text in, text out. No DOM and no WebGL, so the server and
 * `tests/lab.test.mjs` can both use it.
 *
 * ponytail: regexes, one uniform per line. `varying`, `#include`, `light()` and
 * a real `vertex()` are not supported; reach for a parser only if a shader that
 * matters needs one.
 */
export type Uniform =
  | {kind: 'range'; type: 'float' | 'int'; name: string; value: number; min: number; max: number}
  | {kind: 'toggle'; type: 'bool'; name: string; value: boolean}
  | {kind: 'color'; type: 'vec3' | 'vec4'; name: string; value: number[]}

const UNIFORM = /^\s*uniform\s+(\w+)\s+(\w+)\s*(?::\s*([^=;]+?))?\s*(?:=\s*([^;]+))?;/

/** Only 2D shaders can be drawn here. The rest run in Godot, or show a picture. */
export function isLive(code: string | null): code is string {
  return /^\s*shader_type\s+canvas_item\s*;/m.test(code ?? '')
}

const numbers = (text: string | undefined) => (text?.match(/-?\d*\.?\d+/g) ?? []).map(Number)

/** The control a uniform's line asks for, or `null` when it is not one a visitor can turn. */
export function uniformOn(line: string): Uniform | null {
  const match = UNIFORM.exec(line)
  if (!match) return null
  const [, type, name = '', hint = '', preset] = match

  if (type === 'bool') return {kind: 'toggle', type, name, value: preset?.trim() === 'true'}
  if (type === 'float' || type === 'int') {
    const value = numbers(preset)[0] ?? 0
    const range = /hint_range\s*\(([^)]*)\)/.exec(hint)
    // No range written: one that holds the value with room either side of it.
    const [min = 0, max = 1] = range
      ? numbers(range[1])
      : [Math.min(0, value * 2), Math.max(1, value * 2)]
    return {kind: 'range', type, name, value, min, max}
  }
  if ((type === 'vec3' || type === 'vec4') && hint.includes('source_color')) {
    const size = type === 'vec3' ? 3 : 4
    const given = numbers(preset?.replace(/^\s*vec\d/, ''))
    const value =
      given.length === size ? given : Array.from({length: size}, () => given[0] ?? (preset ? 0 : 1))
    return {kind: 'color', type, name, value}
  }
  return null
}

export function uniformsOf(code: string): Uniform[] {
  return code
    .split('\n')
    .map(uniformOn)
    .filter((uniform) => uniform !== null)
}

export interface Sampler {
  name: string
  /** Godot's filter hint. Mipmaps only when asked for: they draw seams where a coordinate jumps. */
  filter: 'nearest' | 'linear' | 'mipmap'
  /** Marked `hint_screen_texture`: what is already drawn behind the shader. */
  isScreen: boolean
}

/** The textures a shader reads, `TEXTURE` (the sprite) aside. */
export function samplersOf(code: string): Sampler[] {
  return [...code.matchAll(/^\s*uniform\s+sampler2D\s+(\w+)([^;]*)/gm)].map(
    ([, name = '', hint = '']) => ({
      name,
      filter: hint.includes('mipmap')
        ? 'mipmap'
        : hint.includes('filter_nearest')
          ? 'nearest'
          : 'linear',
      isScreen: hint.includes('hint_screen_texture'),
    }),
  )
}

/** A value as Godot code. A float always keeps its point: `1` is a type error there. */
export function literal(uniform: Uniform): string {
  if (uniform.kind === 'toggle') return String(uniform.value)
  if (uniform.kind === 'color') {
    return `${uniform.type}(${uniform.value.map((v) => v.toFixed(2)).join(', ')})`
  }
  if (uniform.type === 'int') return String(Math.round(uniform.value))
  const small = uniform.max - uniform.min < 1
  return uniform.value.toFixed(small ? 3 : 2)
}

/** The code with one uniform's default rewritten, so what is copied is what is on screen. */
export function withUniform(code: string, uniform: Uniform): string {
  const line = new RegExp(`^(\\s*uniform\\s+\\w+\\s+${uniform.name}\\b[^=;]*?)\\s*(?:=[^;]*)?;`)
  return code
    .split('\n')
    .map((text) => text.replace(line, (_, head: string) => `${head} = ${literal(uniform)};`))
    .join('\n')
}

/** The code with the values its scene sets, as the runner reports them, in place of its own. */
export function withPreset(code: string, preset: Record<string, string>): string {
  return Object.entries(preset).reduce(
    (text, [name, value]) =>
      text.replace(
        new RegExp(`^(\\s*uniform\\s+\\w+\\s+${name}\\b[^;=]*=)[^;]*;`, 'm'),
        (_, head: string) => `${head} ${value};`,
      ),
    code,
  )
}

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform float TIME;
uniform vec2 _size;
uniform float _top;
uniform sampler2D TEXTURE;
out vec4 COLOR;
vec2 VERTEX;
#define PI 3.14159265359
#define TAU 6.28318530718
#define E 2.71828182846
#define SCREEN_UV vec2(gl_FragCoord.x / _size.x, 1.0 - gl_FragCoord.y / _size.y)
#define UV vec2(SCREEN_UV.x, (SCREEN_UV.y - _top) / (1.0 - _top))
#define FRAGCOORD vec4(gl_FragCoord.x, _size.y - gl_FragCoord.y, gl_FragCoord.zw)
#define TEXTURE_PIXEL_SIZE (1.0 / vec2(textureSize(TEXTURE, 0)))
#define SCREEN_PIXEL_SIZE (1.0 / _size)
`

/**
 * Godot starts COLOR as the sprite. Behind anything see-through, and above
 * `_top`, is the screen if the shader reads it and the page's own black if not.
 */
const tail = (behind: string) => `
void main() {
  COLOR = texture(TEXTURE, UV);
  fragment();
  float shown = SCREEN_UV.y < _top ? 0.0 : clamp(COLOR.a, 0.0, 1.0);
  COLOR = vec4(mix(${behind}, COLOR.rgb, shown), 1.0);
}
`

const HEAD_LINES = HEAD.split('\n').length - 1

export function toGlsl(code: string): string {
  const body = code.split('\n').map((line) => {
    if (/^\s*(shader_type|render_mode|group_uniforms)\b/.test(line)) return ''
    const match = UNIFORM.exec(line)
    if (!match) return line
    const [, type, name, , preset] = match
    // GLSL takes no default here. A control sets the rest; anything else becomes a constant.
    if (type === 'sampler2D' || !preset || uniformOn(line)) return `uniform ${type} ${name};`
    return `const ${type} ${name} = ${preset};`
  })
  const screen = samplersOf(code).find((sampler) => sampler.isScreen)
  const behind = screen ? `texture(${screen.name}, SCREEN_UV).rgb` : 'vec3(0.043, 0.043, 0.039)'
  return HEAD + body.join('\n') + tail(behind)
}

export interface ShaderError {
  /** In the visitor's code, or `null` when the driver did not say. */
  line: number | null
  text: string
}

export function readError(log: string): ShaderError {
  const match = /ERROR:\s*\d+:(\d+):\s*(.*)/.exec(log)
  if (!match) return {line: null, text: log.split('\n')[0]?.trim() || 'It could not be compiled'}
  const line = Number(match[1]) - HEAD_LINES
  return {line: line > 0 ? line : null, text: match[2]?.trim() ?? ''}
}

export type TokenKind = 'comment' | 'keyword' | 'number' | null

const TOKEN =
  /(\/\/.*$)|\b(shader_type|render_mode|uniform|const|void|float|int|bool|vec[234]|mat[234]|sampler2D|return|for|while|if|else|true|false|in|out|inout)\b|\b(\d+\.?\d*)\b/g

/** One line split for colouring. */
export function tokens(line: string): Array<{text: string; kind: TokenKind}> {
  const parts: Array<{text: string; kind: TokenKind}> = []
  let from = 0
  for (const match of line.matchAll(TOKEN)) {
    if (match.index > from) parts.push({text: line.slice(from, match.index), kind: null})
    parts.push({text: match[0], kind: match[1] ? 'comment' : match[2] ? 'keyword' : 'number'})
    from = match.index + match[0].length
  }
  if (from < line.length) parts.push({text: line.slice(from), kind: null})
  return parts
}
