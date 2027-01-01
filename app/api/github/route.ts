import {createHmac, timingSafeEqual} from 'node:crypto'
import {revalidateTag} from 'next/cache'

import {SHADERS_TAG} from '@/lab/github'

/**
 * The shader repo's webhook: a push, or a newly packed scene, and the next visit
 * has the site read the repo again. Without it the site notices within a minute anyway.
 */
export async function POST(request: Request) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET
  if (!secret) {
    return Response.json(
      {message: 'GITHUB_WEBHOOK_SECRET is not set on this deployment'},
      {status: 500},
    )
  }

  const body = await request.text()
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`)
  const given = Buffer.from(request.headers.get('x-hub-signature-256') ?? '')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({message: 'Invalid signature'}, {status: 401})
  }

  const event = request.headers.get('x-github-event')
  const revalidated = event === 'push' || event === 'release'
  // `'max'` keeps the old pages until new ones are built: see `api/revalidate`.
  if (revalidated) revalidateTag(SHADERS_TAG, 'max')
  return Response.json({revalidated, event})
}
