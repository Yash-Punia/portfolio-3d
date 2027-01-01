import type {Metadata} from 'next'
import type {FilteredResponseQueryOptions} from 'next-sanity'
import {draftMode} from 'next/headers'
import {cache} from 'react'

import type {ConsoleContent} from '@/components/console/content'
import {readShaders} from '@/lab/github'
import {readToken, type CacheTag} from '@/sanity/env'
import {client} from '@/sanity/lib/client'
import {urlFor} from '@/sanity/lib/image'
import {
  postQuery,
  postsQuery,
  projectsQuery,
  siteSettingsQuery,
  socialLinksQuery,
  timelineQuery,
} from '@/sanity/lib/queries'

/**
 * How one query is read: from the cache and tagged for the webhook, or straight
 * from Sanity's `drafts` perspective while an editor is previewing.
 *
 * Draft mode (SPEC §3): Sanity serves drafts from a different perspective and
 * only to a token, so the fetch itself has to change, uncached, because a
 * preview that could be served from a cache is not a preview. Published
 * rendering is untouched: the tagged `force-cache` fetches are what the webhook
 * invalidates.
 */
async function reader() {
  const {isEnabled: isDraft} = await draftMode()
  const read = (tag: CacheTag): FilteredResponseQueryOptions =>
    isDraft
      ? {cache: 'no-store', perspective: 'drafts'}
      : {cache: 'force-cache', next: {tags: [tag]}, perspective: 'published'}
  return {read, from: isDraft && readToken ? client.withConfig({token: readToken}) : client}
}

/** Everything the console draws. Once per request, however many of the page's parts ask. */
export const getContent = cache(async (): Promise<ConsoleContent> => {
  const {read, from} = await reader()
  const [settings, socialLinks, projects, timeline, {shaders}, posts] = await Promise.all([
    from.fetch(siteSettingsQuery, {}, read('siteSettings')),
    from.fetch(socialLinksQuery, {}, read('socialLink')),
    from.fetch(projectsQuery, {}, read('project')),
    from.fetch(timelineQuery, {}, read('timelineEntry')),
    readShaders(),
    from.fetch(postsQuery, {}, read('post')),
  ])
  return {settings, socialLinks, projects, timeline, shaders, posts}
})

export const getPost = cache(async (slug: string) => {
  const {read, from} = await reader()
  return from.fetch(postQuery, {slug}, read('post'))
})

/** A sharing image, at the size the cards want. */
export function shareImage(source: Parameters<typeof urlFor>[0] | null | undefined) {
  if (!source || !(source as {asset?: unknown}).asset) return null
  return urlFor(source).width(1200).height(630).fit('crop').auto('format').url()
}

/**
 * The metadata of anything with an address of its own. Next replaces the
 * layout's `openGraph` whole rather than merging it, so this says all of it,
 * the generated card included when the item has no picture.
 */
export function itemMetadata({
  title,
  description,
  path,
  image,
  type = 'website',
  name,
}: {
  title: string | null
  description?: string | null
  path: string
  image?: string | null
  type?: 'website' | 'article'
  name: string | null | undefined
}): Metadata {
  const full = [title, name].filter(Boolean).join(' — ')
  const images = [image ?? '/opengraph-image']
  return {
    title: full,
    description: description ?? undefined,
    alternates: {canonical: path},
    openGraph: {
      type,
      url: path,
      siteName: name ?? undefined,
      title: full,
      description: description ?? undefined,
      locale: 'en_GB',
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title: full,
      description: description ?? undefined,
      images,
    },
  }
}

/** Structured data as a script's text. `<` is escaped: a title must not be able to close the tag. */
export function jsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
