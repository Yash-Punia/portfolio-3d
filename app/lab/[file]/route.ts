import {download, readShaders} from '@/lab/github'

/**
 * A shader's pictures, and the packed scenes, out of the private shader repo.
 * Only files a current `lab.json` leads to. Each name holds its content's hash,
 * so it can be cached for good.
 */
export async function GET(_: Request, {params}: RouteContext<'/lab/[file]'>) {
  const {file: name} = await params
  const file = (await readShaders()).files.get(name)
  if (!file) return new Response('Not found', {status: 404})

  // Streamed: a pack is over the size a Vercel function may return in one piece.
  const {body} = await download(file)
  return new Response(body, {
    headers: {
      'content-type': file.type,
      'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      // The scene's frame is sandboxed, which makes it another origin.
      'access-control-allow-origin': '*',
    },
  })
}
