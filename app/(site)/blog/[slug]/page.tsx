import type {Metadata} from 'next'
import {notFound} from 'next/navigation'
import Link from 'next/link'

import {getContent, getPost, itemMetadata, jsonLd, shareImage} from '@/app/(site)/content'
import {siteUrl} from '@/app/site'
import {postMeta} from '@/components/console/content'
import {itemAt, postPath} from '@/components/console/routes'
import {Page} from '@/components/reader/Page'
import {PostBody} from '@/components/reader/PostBody'
import {ReaderBar} from '@/components/reader/ReaderBar'
import {ThemeSwitch} from '@/components/reader/ThemeSwitch'
import {client} from '@/sanity/lib/client'
import {postsQuery} from '@/sanity/lib/queries'

type Props = PageProps<'/blog/[slug]'>

/** Built ahead; one published later is built on its first visit. */
export async function generateStaticParams() {
  const posts = await client.fetch(postsQuery)
  return posts.flatMap(({slug}) => (slug ? [{slug}] : []))
}

async function find({params}: Props) {
  const {slug} = await params
  const content = await getContent()
  const item = itemAt(`/blog/${slug}`, content)
  const listed = item && content.posts[item.index]
  const post = listed?.slug ? await getPost(listed.slug) : null
  // The list is newest first, so the next one to read is the one before it in time.
  const next = item ? content.posts[item.index + 1] : undefined
  return {content, post, next, path: listed ? postPath(listed) : '/blog'}
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const {content, post, path} = await find(props)
  if (!post) return {}
  return itemMetadata({
    title: post.title,
    description: post.summary,
    path,
    image: shareImage(post.cover),
    type: 'article',
    name: content.settings?.fullName,
  })
}

export default async function PostPage(props: Props) {
  const {content, post, next, path} = await find(props)
  if (!post) notFound()

  return (
    <Page themed>
      <script
        dangerouslySetInnerHTML={{
          __html: jsonLd({
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: post.title,
            description: post.summary ?? undefined,
            datePublished: post.publishedAt,
            image: shareImage(post.cover) ?? undefined,
            url: siteUrl() + path,
            author: {'@type': 'Person', name: content.settings?.fullName, url: siteUrl()},
          }),
        }}
        type="application/ld+json"
      />
      <ReaderBar href="/blog">
        <ThemeSwitch />
      </ReaderBar>
      <main>
        <article className="post">
          <h1>{post.title}</h1>
          <p className="post-meta">{postMeta(post)}</p>
          <PostBody body={post.body} />
          {next ? (
            <Link className="post-next" href={postPath(next)}>
              <small>Next post</small>
              {next.title}
            </Link>
          ) : null}
        </article>
      </main>
    </Page>
  )
}
