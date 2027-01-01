// Run with `pnpm test`. Node reads the TypeScript itself.
import assert from 'node:assert/strict'
import {test} from 'node:test'

import {depthOf, gridMove, itemAt, pathOf, screensOf, viewAt} from '../components/console/routes.ts'
import {
  isLive,
  readError,
  samplersOf,
  toGlsl,
  uniformsOf,
  withPreset,
  withUniform,
} from '../components/shader/godot.ts'
import {readShaders} from '../lab/github.ts'

const content = {
  projects: [{slug: 'black'}, {slug: null}, {slug: 'é t'}],
  shaders: [{slug: 'lava'}],
  posts: [],
}

test('addresses round-trip, odd slugs included', () => {
  const view = {screen: 'games', isProjectOpen: true, gameIndex: 2}
  const path = pathOf(view, content)
  assert.equal(path, '/projects/%C3%A9%20t')
  assert.deepEqual(viewAt(path, content), view)
  assert.equal(pathOf({...view, gameIndex: 1}, content), '/')
})

test('an address that names nothing is null', () => {
  for (const path of [
    '/nope',
    '/projects',
    '/projects/nope',
    '/projects/black/x',
    '/blog',
    '/%E0',
  ]) {
    assert.equal(viewAt(path, content), null, path)
  }
  assert.equal(viewAt('/shaders/lava', content), null)
  assert.deepEqual(itemAt('/shaders/lava', content), {screen: 'lab', index: 0})
  assert.equal(itemAt('/shaders', content), null)
})

test('no empty tabs', () => {
  assert.deepEqual(screensOf(content), ['games', 'lab', 'about'])
  assert.deepEqual([depthOf('/'), depthOf('/about'), depthOf('/projects/a')], [0, 1, 2])
})

test('grid moves', () => {
  // 3 across, 7 items: rows 0-2, 3-5, 6.
  assert.equal(gridMove(1, 'up', 3, 7), null)
  assert.equal(gridMove(5, 'up', 3, 7), 2)
  assert.equal(gridMove(5, 'down', 3, 7), 6)
  assert.equal(gridMove(6, 'down', 3, 7), 6)
  assert.equal(gridMove(6, 'right', 3, 7), 6)
  assert.equal(gridMove(0, 'left', 3, 7), 0)
})

const CODE = `shader_type canvas_item;
uniform float speed : hint_range(0.0, 5.0, 0.1) = 1.5;
uniform vec4 tint : source_color = vec4(1.0, 0.5, 0.0, 1.0);
uniform vec3 plain : source_color;
uniform int steps = 4;
uniform bool on = true;
uniform vec2 offset = vec2(0.5, 0.5);
uniform sampler2D noise_tex : repeat_enable;
void fragment() { COLOR = tint; }`

test('controls come from the uniforms', () => {
  const uniforms = uniformsOf(CODE)
  assert.deepEqual(
    uniforms.map((u) => [u.name, u.kind, u.value]),
    [
      ['speed', 'range', 1.5],
      ['tint', 'color', [1, 0.5, 0, 1]],
      ['plain', 'color', [1, 1, 1]],
      ['steps', 'range', 4],
      ['on', 'toggle', true],
    ],
  )
  assert.equal(uniforms[0].max, 5)
})

test('a control writes back only its own line', () => {
  const [speed] = uniformsOf(CODE)
  const next = withUniform(CODE, {...speed, value: 3})
  assert.match(next, /hint_range\(0\.0, 5\.0, 0\.1\) = 3\.00;/)
  assert.equal(next.replace('= 3.00;', '= 1.5;'), CODE)
  assert.equal(uniformsOf(next)[0].value, 3)
})

test('translation keeps line numbers, so errors name the right one', () => {
  const lines = toGlsl(CODE).split('\n')
  const at = lines.findIndex((line) => line.startsWith('void fragment'))
  assert.equal(readError(`ERROR: 0:${at + 1}: 'x' : undeclared identifier`).line, 9)
  assert.ok(lines.includes('const vec2 offset = vec2(0.5, 0.5);'))
  assert.ok(lines.includes('uniform float speed;'))
  assert.ok(lines.includes('uniform sampler2D noise_tex;'))
})

test('textures are read the way their hints say', () => {
  const code = `uniform sampler2D screen : hint_screen_texture, filter_nearest;
uniform sampler2D noise : repeat_enable, filter_linear; // seamless
uniform sampler2D leaves : filter_linear_mipmap;
uniform sampler2D plain;`
  assert.deepEqual(
    samplersOf(code).map((s) => [s.name, s.filter, s.isScreen]),
    [
      ['screen', 'nearest', true],
      ['noise', 'linear', false],
      ['leaves', 'mipmap', false],
      ['plain', 'linear', false],
    ],
  )
  assert.match(toGlsl(code), /mix\(texture\(screen, SCREEN_UV\)\.rgb/)
  assert.doesNotMatch(toGlsl(CODE), /texture\(screen/)
})

test('only canvas_item runs', () => {
  assert.equal(isLive(CODE), true)
  assert.equal(isLive('shader_type spatial;'), false)
  assert.equal(isLive(null), false)
})

test("a scene's own values go into the code", () => {
  const next = withPreset(CODE, {tint: 'vec4(0.1, 0.2, 0.3, 1.0)', gone: '1.0'})
  assert.equal(next, CODE.replace('vec4(1.0, 0.5, 0.0, 1.0)', 'vec4(0.1, 0.2, 0.3, 1.0)'))
})

/** A GitHub with two commits: `old` has a pack, `new` is the head. */
function github(commits, {status = 200} = {}) {
  const blobs = new Map()
  globalThis.fetch = async (url) => {
    const path = String(url).split('/shader-library-godot')[1]
    const answer = (body) => new Response(body, {status})
    if (path === '/commits/main') return answer('new')
    if (path.startsWith('/releases')) {
      const assets = [{id: 7, name: 'lab.pck', size: 9, state: 'uploaded'}]
      return answer(JSON.stringify([{tag_name: 'lab-old', published_at: '2027-01-01', assets}]))
    }
    const commit = /trees\/(\w+)/.exec(path)?.[1]
    if (!commit) return answer(blobs.get(path.split('/').pop()))
    const tree = Object.entries(commits[commit]).map(([name, body]) => {
      const sha = Buffer.from(commit + name).toString('hex')
      blobs.set(sha, typeof body === 'string' ? body : JSON.stringify(body))
      return {path: `shaders/${name}`, sha, type: 'blob'}
    })
    return answer(JSON.stringify({tree}))
  }
}

test('only listed folders and the files they name leave the repo', async () => {
  process.env.GITHUB_SHADERS_TOKEN = 'test'
  const files = {
    'two_d/lab.json': {
      order: 20,
      shader: 'a.gdshader',
      cover: 'lab/cover.jpg',
      textures: {noise: 'art/noise.png', stolen: '../secret/art.png', script: 'scene.gd'},
    },
    'two_d/a.gdshader': 'shader_type canvas_item;',
    'two_d/README.md':
      '# Two\r\n\r\n![x](p.png)\r\n\r\nMakes **it** [glow](u).\r\n\r\n**Examples:** x',
    'two_d/lab/cover.jpg': '',
    'two_d/art/noise.png': '',
    'two_d/scene.gd': '',
    'bare_one/lab.json': {order: 10, shader: 'b.gdshader'},
    'bare_one/b.gdshader': 'b',
    'broken/lab.json': '{"order": 1,',
    'broken/c.gdshader': 'c',
    'missing/lab.json': {shader: 'nope.gdshader'},
    'secret/s.gdshader': 's',
    'secret/art.png': '',
  }
  github({new: files, old: {}})
  const {shaders, files: served} = await readShaders()
  assert.deepEqual(
    shaders.map(({slug, title, summary}) => [slug, title, summary]),
    [
      ['bare-one', 'bare one', null],
      ['two-d', 'Two', 'Makes it glow.'],
    ],
  )
  const [, two] = shaders
  assert.deepEqual(
    two.textures.map(({url}) => url !== null),
    [true, false, false],
  )
  assert.deepEqual(
    [...served.keys()].sort(),
    [two.cover, two.textures[0].url].map((url) => url.slice(5)).sort(),
  )
})

test('a scene is read at the commit its pack was made from', async () => {
  const lab = {shader: 'a.gdshader', scene: 's.tscn'}
  github({
    new: {
      'x/lab.json': lab,
      'x/a.gdshader': 'newer',
      'y/lab.json': lab,
      'y/a.gdshader': 'just pushed',
    },
    old: {
      'x/lab.json': lab,
      'x/a.gdshader': 'packed',
      'gone/lab.json': lab,
      'gone/a.gdshader': 'g',
    },
  })
  const {shaders, files} = await readShaders()
  assert.deepEqual(
    shaders.map(({slug, code, scene}) => [slug, code, scene.pack]),
    [
      ['x', 'packed', '/lab/old.pck'],
      ['y', 'just pushed', null],
    ],
  )
  assert.equal(shaders[0].scene.path, 'shaders/x/s.tscn')
  assert.equal(files.get('old.pck').path, '/releases/assets/7')
})

test('when GitHub fails the read throws, so the cached page stays', async () => {
  github({new: {}, old: {}}, {status: 500})
  await assert.rejects(readShaders(), /GitHub answered 500/)
})
