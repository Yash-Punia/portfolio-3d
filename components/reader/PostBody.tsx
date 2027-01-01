import {PortableText, type InferStrictComponents} from 'next-sanity'

import {Simulation} from '@/components/reader/Simulation'
import type {PostQueryResult} from '@/sanity.types'
import {urlFor} from '@/sanity/lib/image'

type Body = NonNullable<NonNullable<PostQueryResult>['body']>

/** Twice the widest a figure is drawn. */
const WIDTH = 1840

const components = {
  types: {
    image: ({value}) =>
      value.asset ? (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element -- Sanity's CDN sizes it (see media.tsx) */}
          <img
            alt={value.alt ?? ''}
            height={value.height ?? undefined}
            loading="lazy"
            src={urlFor(value).width(WIDTH).fit('max').auto('format').url()}
            style={value.lqip ? {background: `url(${value.lqip}) center / cover`} : undefined}
            width={value.width ?? undefined}
          />
          {value.caption ? <figcaption>{value.caption}</figcaption> : null}
        </figure>
      ) : null,
    codeBlock: ({value}) => (
      // Focusable, so a keyboard can scroll a line that runs off the side.
      <pre tabIndex={0}>
        <code>{value.code}</code>
      </pre>
    ),
    simulation: ({value}) =>
      value.path ? (
        <Simulation
          caption={value.caption}
          path={value.path}
          poster={
            value.poster?.asset
              ? urlFor(value.poster).width(WIDTH).height(1035).fit('crop').auto('format').url()
              : undefined
          }
          title={value.title ?? 'Simulation'}
        />
      ) : null,
  },
  marks: {
    link: ({value, children}) => <a href={value?.href}>{children}</a>,
  },
} satisfies InferStrictComponents<Body>

export function PostBody({body}: {body: NonNullable<PostQueryResult>['body']}) {
  return body ? <PortableText components={components} value={body} /> : null
}
