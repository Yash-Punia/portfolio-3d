import Link from 'next/link'

import {Page} from '@/components/reader/Page'

export default function NotFound() {
  return (
    <Page>
      <main className="missing">
        <h1>Nothing at this address</h1>
        <p>The link may be old, or the page may have been renamed.</p>
        <Link href="/">Open the console</Link>
      </main>
    </Page>
  )
}
