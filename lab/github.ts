/**
 * The Lab's shaders, read from the `shader-library-godot` repo on GitHub.
 *
 * A push there is the whole of publishing: a folder in `shaders/` with a
 * `lab.json` is a shader on the site. The repo is private, so nothing else of it
 * may leave: `files` lists every file the site will hand out, and
 * `app/lab/[file]` serves only what is on it.
 *
 * Which commit is newest is asked at most once a minute, or at once after the
 * webhook (`app/api/github`). Everything else is read by its hash, which never
 * changes, and cached for good. A failed read throws, so the cached page stays up.
 */
import type {Shader} from '@/components/console/content'

const REPO = 'https://api.github.com/repos/Yash-Punia/shader-library-godot'

/** The cache tag the webhook clears. */
export const SHADERS_TAG = 'shaders'

/** Pictures a browser can show. Anything else a `lab.json` names is ignored. */
const PICTURES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
}

export interface LabFile {
  /** Where GitHub keeps it. */
  path: string
  type: string
}

/** What a `lab.json` may hold. `web/check.mjs` in the shader repo explains it to whoever writes one. */
interface Lab {
  order?: number
  shader?: string
  scene?: string
  cover?: string
  textures?: Record<string, string>
  top?: number
}

interface Release {
  tag_name: string
  published_at: string | null
  assets: Array<{id: number; name: string; size: number; state: string}>
}

/** File path to content hash, for one commit. */
type Tree = Map<string, string>

const RAW = 'application/vnd.github.raw+json'

async function ask(path: string, accept: string, cache: RequestInit): Promise<Response> {
  const response = await fetch(REPO + path, {
    ...cache,
    headers: {
      accept,
      authorization: `Bearer ${process.env.GITHUB_SHADERS_TOKEN}`,
      'user-agent': 'portfolio',
      'x-github-api-version': '2022-11-28',
    },
  })
  if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${path}`)
  return response
}

const fresh: RequestInit = {next: {revalidate: 60, tags: [SHADERS_TAG]}}
const forGood: RequestInit = {cache: 'force-cache'}

/** One file's bytes, for `app/lab/[file]`. The CDN keeps them, so this does not. */
export function download(file: LabFile): Promise<Response> {
  const accept = file.path.startsWith('/releases/') ? 'application/octet-stream' : RAW
  return ask(file.path, accept, {cache: 'no-store'})
}

async function treeAt(commit: string): Promise<Tree> {
  const response = await ask(`/git/trees/${commit}?recursive=1`, 'application/json', forGood)
  const {tree} = (await response.json()) as {
    tree: Array<{path: string; sha: string; type: string}>
  }
  return new Map(tree.filter(({type}) => type === 'blob').map(({path, sha}) => [path, sha]))
}

async function text(tree: Tree, path: string): Promise<string | null> {
  const sha = tree.get(path)
  if (!sha) return null
  const response = await ask(`/git/blobs/${sha}`, RAW, forGood)
  return (await response.text()).replace(/\r\n/g, '\n')
}

async function labIn(tree: Tree, folder: string): Promise<Lab | null> {
  const source = await text(tree, `shaders/${folder}/lab.json`)
  if (!source) return null
  try {
    const lab: unknown = JSON.parse(source)
    return lab && typeof lab === 'object' ? lab : null
  } catch {
    return null
  }
}

/** The title and the first paragraph, as plain text. */
export function readmeOf(source: string | null): {title: string | null; summary: string | null} {
  const title = /^# +(.+)$/m.exec(source ?? '')
  const after = title ? source!.slice(title.index + title[0].length) : ''
  const paragraph = after
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .find((block) => block && !/^(!\[|#|<|\||[-*] |```)/.test(block))
  return {
    title: title?.[1]?.trim() ?? null,
    summary:
      paragraph
        ?.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[*`]/g, '')
        .replace(/\s+/g, ' ') ?? null,
  }
}

/** Every shader with a `lab.json`, in order, and every file the site may serve for them. */
export async function readShaders(): Promise<{shaders: Shader[]; files: Map<string, LabFile>}> {
  const files = new Map<string, LabFile>()
  // Like the other secrets: without it the site still runs, with no Lab.
  if (!process.env.GITHUB_SHADERS_TOKEN) return {shaders: [], files}

  const [newest, releases] = await Promise.all([
    ask('/commits/main', 'application/vnd.github.sha', fresh).then((r) => r.text()),
    ask('/releases?per_page=10', 'application/json', fresh).then(
      (r) => r.json() as Promise<Release[]>,
    ),
  ])
  // The Action names each pack's release by the commit it was made from.
  const packs = releases.flatMap(({tag_name, published_at, assets}) => {
    const asset = assets.find(({name, state}) => name === 'lab.pck' && state === 'uploaded')
    return asset && tag_name.startsWith('lab-')
      ? [{...asset, commit: tag_name.slice(4), at: published_at ?? ''}]
      : []
  })
  const pack = packs.sort((a, b) => b.at.localeCompare(a.at))[0]
  const [head, packed] = await Promise.all([treeAt(newest), pack ? treeAt(pack.commit) : null])

  const folders = [...head.keys()].flatMap((path) => {
    const folder = /^shaders\/([^/]+)\/lab\.json$/.exec(path)?.[1]
    return folder ? [folder] : []
  })

  const read = await Promise.all(
    folders.map(async (folder) => {
      let tree = head
      let lab = await labIn(head, folder)
      let scene: Shader['scene'] = null
      if (lab?.scene) {
        scene = {path: '', shader: '', pack: null, size: 0}
        // Read at the pack's commit, so the code is never ahead of the scene it runs in.
        const then = packed && (await labIn(packed, folder))
        if (pack && packed && then?.scene && then.shader) {
          tree = packed
          lab = then
          const name = `${pack.commit}.pck`
          files.set(name, {
            path: `/releases/assets/${pack.id}`,
            type: 'application/octet-stream',
          })
          const at = `shaders/${folder}/`
          scene = {
            path: at + then.scene,
            shader: at + then.shader,
            pack: `/lab/${name}`,
            size: pack.size,
          }
        }
      }

      const at = `shaders/${folder}/`
      const code = lab?.shader ? await text(tree, at + lab.shader) : null
      if (!lab || code === null) {
        console.warn(`${at}lab.json is broken or names no shader, so it is not in the Lab`)
        return []
      }

      const picture = (name: string | undefined): string | null => {
        const sha = name ? tree.get(at + name) : undefined
        const ending = name?.split('.').pop()?.toLowerCase() ?? ''
        const type = PICTURES[ending]
        if (!sha || !type) return null
        files.set(`${sha}.${ending}`, {path: `/git/blobs/${sha}`, type})
        return `/lab/${sha}.${ending}`
      }

      const {title, summary} = readmeOf(await text(tree, `${at}README.md`))
      const shader: Shader = {
        _id: folder,
        slug: folder.replaceAll('_', '-'),
        title: title ?? folder.replaceAll('_', ' '),
        summary,
        code,
        cover: picture(lab.cover),
        textures: Object.entries(lab.textures ?? {}).map(([name, file]) => ({
          name,
          url: picture(file),
        })),
        top: lab.top ?? 0,
        scene,
      }
      return [{shader, order: lab.order ?? Infinity}]
    }),
  )
  const shaders = read
    .flat()
    .sort((a, b) => a.order - b.order || a.shader.slug.localeCompare(b.shader.slug))
    .map(({shader}) => shader)
  return {shaders, files}
}
