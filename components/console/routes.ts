import type {Screen} from './store'

/**
 * Where everything lives, as addresses. Pure and server-safe: the page uses it
 * to 404 an address that names nothing, and the console uses it to keep the URL
 * and the screen in step (`address.ts`).
 *
 * Console addresses show the console: `/`, `/shaders`, `/blog`, `/about` and
 * `/projects/<slug>`. Page addresses are real pages laid over it:
 * `/shaders/<slug>` and `/blog/<slug>`.
 */
interface Slugged {
  slug: string | null
}

export interface Listed {
  projects: Slugged[]
  shaders: Slugged[]
  posts: Slugged[]
}

/** What the console is showing, as far as an address can say. */
export interface View {
  screen: Screen
  isProjectOpen: boolean
  gameIndex?: number
}

const TAB_PATHS: Record<Screen, string> = {
  games: '/',
  lab: '/shaders',
  blog: '/blog',
  about: '/about',
}

/** Shaders across, in the Lab's grid. The D-pad and the drawing both count by it. */
export const LAB_COLUMNS = 3

/**
 * The tabs' names, the same on both consoles. Which of them show, and in what
 * order, is `screensOf`. About holds the profile, the links and
 * the Experience index (design turn 6).
 */
export const SCREEN_LABELS: Record<Screen, string> = {
  games: 'Games',
  lab: 'Lab',
  blog: 'Blog',
  about: 'About',
}

/** The tabs, in order. Lab and Blog appear with their first published item: no empty tabs. */
export function screensOf(content: Listed): Screen[] {
  const screens: Screen[] = ['games']
  if (content.shaders.length > 0) screens.push('lab')
  if (content.posts.length > 0) screens.push('blog')
  screens.push('about')
  return screens
}

/** Slugs are compared encoded, so an odd one never has to be decoded (which can throw). */
function indexOfSlug(list: Slugged[], segment: string | undefined): number {
  return list.findIndex((item) => item.slug && encodeURIComponent(item.slug) === segment)
}

const segments = (path: string) => path.split('/').filter(Boolean)

export function projectPath(project: Slugged | undefined): string {
  return project?.slug ? `/projects/${encodeURIComponent(project.slug)}` : '/'
}

export function shaderPath(shader: Slugged): string {
  return `/shaders/${encodeURIComponent(shader.slug ?? '')}`
}

export function postPath(post: Slugged): string {
  return `/blog/${encodeURIComponent(post.slug ?? '')}`
}

/** The address of what the console shows. */
export function pathOf(view: View, content: Listed): string {
  if (view.screen === 'games' && view.isProjectOpen) {
    return projectPath(content.projects[view.gameIndex ?? 0])
  }
  return TAB_PATHS[view.screen]
}

/** The console view at an address, or `null` when the address is a page or nothing. */
export function viewAt(path: string, content: Listed): View | null {
  const [first, second, ...rest] = segments(path)
  if (rest.length > 0) return null
  if (first === 'projects') {
    const gameIndex = indexOfSlug(content.projects, second)
    return gameIndex < 0 ? null : {screen: 'games', isProjectOpen: true, gameIndex}
  }
  if (second !== undefined) return null
  const screen = screensOf(content).find((name) => TAB_PATHS[name] === `/${first ?? ''}`)
  return screen ? {screen, isProjectOpen: false} : null
}

/** The shader or post a page address names, so the console can be left pointing at it. */
export function itemAt(
  path: string,
  content: Listed,
): {screen: 'lab' | 'blog'; index: number} | null {
  const [first, second, ...rest] = segments(path)
  if (rest.length > 0) return null
  const screen = first === 'shaders' ? 'lab' : first === 'blog' ? 'blog' : null
  if (!screen) return null
  const index = indexOfSlug(screen === 'lab' ? content.shaders : content.posts, second)
  return index < 0 ? null : {screen, index}
}

/** How many steps in from the front an address is. Decides whether a change is a push or a step back. */
export function depthOf(path: string): number {
  return segments(path).length
}

/**
 * One D-pad move in a grid. `null` means the move leaves the top edge, which is
 * where the tabs are. Down from a full row onto a short last one lands on its end.
 */
export function gridMove(
  index: number,
  direction: 'up' | 'down' | 'left' | 'right',
  columns: number,
  count: number,
): number | null {
  if (direction === 'left') return Math.max(index - 1, 0)
  if (direction === 'right') return Math.min(index + 1, count - 1)
  if (direction === 'up') return index < columns ? null : index - columns
  const lastRow = Math.floor((count - 1) / columns)
  return Math.floor(index / columns) === lastRow ? index : Math.min(index + columns, count - 1)
}
