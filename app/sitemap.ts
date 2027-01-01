import type {MetadataRoute} from 'next'

import {siteUrl} from '@/app/site'
import {postPath, projectPath, shaderPath} from '@/components/console/routes'
import {readShaders} from '@/lab/github'
import {client} from '@/sanity/lib/client'
import {postsQuery, projectsQuery} from '@/sanity/lib/queries'

/**
 * SPEC §11.8. The front page, and everything with an address of its own: each
 * project, shader and post. The tabs are left out, because `/blog` and the rest
 * are the same console as `/`. Tagged like the pages, so publishing updates it.
 *
 * `/studio` is deliberately absent, and `robots.ts` disallows it.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const tagged = (tag: string) => ({cache: 'force-cache' as const, next: {tags: [tag]}})
  const [projects, {shaders}, posts] = await Promise.all([
    client.fetch(projectsQuery, {}, tagged('project')),
    readShaders(),
    client.fetch(postsQuery, {}, tagged('post')),
  ])
  const url = (path: string) => siteUrl() + path

  return [
    {url: url('/'), changeFrequency: 'monthly', priority: 1},
    ...projects.filter(({slug}) => slug).map((project) => ({url: url(projectPath(project))})),
    ...shaders.map((shader) => ({url: url(shaderPath(shader))})),
    ...posts.map((post) => ({
      url: url(postPath(post)),
      lastModified: post.publishedAt ?? undefined,
    })),
  ]
}
