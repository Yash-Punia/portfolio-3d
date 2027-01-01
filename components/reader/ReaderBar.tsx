'use client'

import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {useEffect, useRef, type ReactNode} from 'react'

import {Icon} from '@/components/reader/Icon'

/**
 * The strip along the top of a page: the console, put down and small, which is
 * the way back to it. Its screen shows `screen` when it is given one, and
 * otherwise fills as the page is read.
 */
export function ReaderBar({
  href,
  screen,
  children,
}: {
  href: string
  screen?: ReactNode
  children?: ReactNode
}) {
  const router = useRouter()
  const fill = useRef<HTMLElement>(null)

  // Escape is the console's B: back out.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (event.target instanceof Element && event.target.closest('input, textarea')) return
      router.push(href)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [router, href])

  useEffect(() => {
    function onScroll() {
      const room = document.documentElement.scrollHeight - window.innerHeight
      fill.current?.style.setProperty('scale', `${room > 0 ? window.scrollY / room : 1} 1`)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, {passive: true})
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className="reader-bar">
      <Link href={href}>
        <Icon name="back" />
        <span aria-hidden className="reader-mini">
          <span>{screen ?? <i ref={fill} />}</span>
        </span>
        <span className="bar-word">
          Back<span className="reader-wide"> to console</span>
        </span>
      </Link>
      <div>{children}</div>
    </header>
  )
}
