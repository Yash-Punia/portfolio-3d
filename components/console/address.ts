import {useEffect} from 'react'

import {siteTitle, type ConsoleContent} from '@/components/console/content'
import {depthOf, itemAt, pathOf, SCREEN_LABELS, viewAt} from '@/components/console/routes'
import {useConsole} from '@/components/console/store'

/** The browser tab's name. Pages name themselves; moves inside the console load no page to do it. */
function retitle(content: ConsoleContent) {
  const {screen, isProjectOpen, gameIndex} = useConsole.getState()
  const item =
    screen !== 'games'
      ? SCREEN_LABELS[screen]
      : isProjectOpen
        ? content.projects[gameIndex]?.title
        : null
  const title = item
    ? [item, content.settings?.fullName].filter(Boolean).join(' — ')
    : siteTitle(content.settings)
  if (title && document.title !== title) document.title = title
}

/**
 * The URL and the console, kept in step.
 *
 * The console is one mounted object, so moving around it never loads a page: it
 * writes the address with `history` and Next's router follows. Going further in
 * pushes an entry; moving sideways (project to project) replaces it; stepping
 * out goes *back* over the entry that led in, so the browser's Back button
 * never replays a screen the visitor already closed.
 *
 * `inApp` on an entry means the one before it is ours. Without it (a link
 * opened cold) there is nothing to go back to, so stepping out replaces.
 *
 * `page` is the address of the page up over the console, if one is.
 */
export function useAddress(content: ConsoleContent, page: string | null) {
  useEffect(() => {
    /** Between `history.back()` and its `popstate`, the address is not ours to compare with. */
    let stepping = false

    function sync() {
      const here = window.location.pathname
      // A post, a shader page or a 404 owns the address while it is up.
      if (stepping || !viewAt(here, content)) return
      const path = pathOf(useConsole.getState(), content)
      if (path === here) return

      const url = path + window.location.search
      const inApp = Boolean((window.history.state as {inApp?: boolean} | null)?.inApp)
      if (depthOf(path) > depthOf(here)) window.history.pushState({inApp: true}, '', url)
      else if (depthOf(path) === depthOf(here) || !inApp) {
        window.history.replaceState({inApp}, '', url)
      } else {
        stepping = true
        window.history.back()
      }
      retitle(content)
    }

    function onPopState() {
      // Our own step back: the store already knows where it is, so it corrects the address.
      if (stepping) {
        stepping = false
        sync()
        return
      }
      const view = viewAt(window.location.pathname, content)
      if (!view) return
      useConsole.getState().show(view)
      retitle(content)
    }

    window.addEventListener('popstate', onPopState)
    const unsubscribe = useConsole.subscribe(sync)
    return () => {
      window.removeEventListener('popstate', onPopState)
      unsubscribe()
    }
  }, [content])

  /*
    A cold load, or a page opening or closing over the console: the address
    wins. A page leaves the console on its own item, so closing it lands there.
  */
  useEffect(() => {
    const path = window.location.pathname
    const item = itemAt(path, content)
    if (item) {
      useConsole.getState().show({screen: item.screen, isProjectOpen: false})
      useConsole.setState(item.screen === 'lab' ? {labIndex: item.index} : {postIndex: item.index})
      return
    }
    const view = viewAt(path, content)
    if (view) useConsole.getState().show(view)
  }, [page, content])
}
