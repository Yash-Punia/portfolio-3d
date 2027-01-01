import {draftMode} from 'next/headers'

import {getContent} from '@/app/(site)/content'
import {ConsoleStage} from '@/components/console/ConsoleStage'

import './reader.css'

/**
 * The console, under every page of the site.
 *
 * It lives in the layout so it stays mounted while a post or a shader page is
 * up over it: closing the page shows the same console, on the same item,
 * without loading or booting again. The Studio is outside this group.
 */
export default async function SiteLayout({children}: LayoutProps<'/'>) {
  const [content, {isEnabled: isDraft}] = await Promise.all([getContent(), draftMode()])

  return (
    <>
      {/*
        A preview that does not say it is a preview is how unpublished copy gets
        mistaken for the live site — and the way out has to be visible, because
        the cookie outlives the tab that set it.
      */}
      {isDraft ? (
        /* eslint-disable-next-line @next/next/no-html-link-for-pages -- a route handler, not a page: it must be a full load */
        <a className="draft-banner" href="/api/draft/disable">
          Draft mode — showing unpublished edits. Leave preview.
        </a>
      ) : null}
      <ConsoleStage content={content} />
      {children}
    </>
  )
}
