'use client'

import {useEffect, type ReactNode} from 'react'

import {openPage} from '@/components/console/actions'
import {postMeta, type ConsoleContent} from '@/components/console/content'
import {LAB_COLUMNS, postPath, shaderPath} from '@/components/console/routes'
import {useConsole} from '@/components/console/store'
import {useT, usePalette} from '@/components/console/tune'
import {Cover} from '@/components/screen/media'
import {Hints, Scroll, stagger, Tap, titleStyle, useRowInView} from '@/components/screen/parts'
import {ShaderCanvas} from '@/components/shader/ShaderCanvas'

/**
 * The Lab and the Blog on the glass. Both are for choosing: the glass is too
 * small to read or to edit code on, so A, or a second tap, opens the item's
 * own page. The desk puts the choice beside a large look at it; the handheld
 * puts the look on top.
 */
interface Props {
  content: ConsoleContent
  compact: boolean
  /** The device's own top strip, with the tabs in it. */
  top: ReactNode
}

/** The space between the tabs and the hints. */
function useFrame(compact: boolean) {
  const t = useT()
  return {
    hintHeight: compact ? 30 : 32,
    hintSize: compact ? t.scrHhHintSize : t.scrDeskHintSize,
    hintGap: compact ? t.scrHhHintGap : t.scrDeskHintGap,
    left: compact ? t.scrHhInfoLeft : t.scrDeskInfoLeft,
    tracking: compact ? t.scrHhTitleTracking : t.scrDeskTitleTracking,
    height: compact ? t.hhGlassHeight : t.deskGlassHeight,
    width: compact ? t.hhGlassWidth : t.deskGlassWidth,
  }
}

/** Every shader as a still, with the chosen one running large beside or above them. */
export function Lab({content, compact, top}: Props) {
  const C = usePalette()
  const f = useFrame(compact)
  const index = useConsole((state) => state.labIndex)
  const select = useConsole((state) => state.select)
  const isOnTabs = useConsole((state) => state.isOnTabs)
  useRowInView(index)
  const shader = content.shaders[index]
  // Unpublished under a visitor's feet, or a stale index: back to one that exists.
  useEffect(() => {
    if (!shader) select('labIndex', 0)
  }, [shader, select])
  if (!shader) return top

  const large = compact ? {width: '100%', height: 190} : {width: 276, height: 276, borderRadius: 5}

  return (
    <>
      {top}
      <div
        style={{
          position: 'absolute',
          inset: `46px 0 ${f.hintHeight}px`,
          display: 'flex',
          flexDirection: compact ? 'column' : 'row-reverse',
          gap: compact ? 6 : 24,
          padding: compact ? 0 : `16px ${f.left}px 0 ${f.left - 5}px`,
        }}
      >
        <div style={{flex: 'none', width: compact ? '100%' : 276}}>
          <ShaderCanvas live shader={shader} style={large} />
          <div
            key={shader._id}
            style={{
              padding: compact ? `12px ${f.left}px 0` : '16px 0 0',
              minHeight: compact ? 78 : 0,
            }}
          >
            <h2 className="scr-in" style={{...titleStyle(compact ? 28 : 32, 0.95, f.tracking)}}>
              {shader.title}
            </h2>
            {shader.summary ? (
              <div
                className="scr-in"
                style={{
                  marginTop: 6,
                  fontSize: compact ? 12.5 : 13,
                  lineHeight: 1.4,
                  color: C.soft,
                  ...stagger(1),
                }}
              >
                {shader.summary}
              </div>
            ) : null}
          </div>
        </div>
        <Scroll style={{flex: 1, minWidth: 0, minHeight: 0}}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${LAB_COLUMNS}, minmax(0, 1fr))`,
              gap: compact ? '12px 12px' : '16px 18px',
              padding: compact ? `6px ${f.left}px 16px` : '5px 5px 20px',
            }}
          >
            {content.shaders.map((item, i) => {
              const selected = i === index
              return (
                <Tap
                  className="scr-tile"
                  dataRow={i}
                  key={item._id}
                  onTap={() => (selected ? openPage(shaderPath(item)) : select('labIndex', i))}
                  selected={selected}
                >
                  <ShaderCanvas
                    shader={item}
                    style={{
                      width: '100%',
                      aspectRatio: compact ? '6/5' : 1,
                      borderRadius: 5,
                      outline: `2px solid ${selected && !isOnTabs ? C.accent : 'transparent'}`,
                      outlineOffset: compact ? 2 : 3,
                    }}
                  />
                  <div
                    style={{
                      marginTop: 7,
                      fontSize: compact ? 11 : 12.5,
                      color: selected ? C.ink : C.soft,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.title}
                  </div>
                </Tap>
              )
            })}
          </div>
        </Scroll>
      </div>
      <Hints
        fontSize={f.hintSize}
        gap={f.hintGap}
        height={f.hintHeight}
        items={[
          ['▲ ▼ ◀ ▶', 'Browse'],
          ['A', 'Open'],
        ]}
        tail={compact ? 'or tap' : 'or click anything'}
      />
    </>
  )
}

/** The posts as a list, the chosen one with its summary, and its cover beside or above. */
export function Blog({content, compact, top}: Props) {
  const C = usePalette()
  const f = useFrame(compact)
  const index = useConsole((state) => state.postIndex)
  const select = useConsole((state) => state.select)
  const isOnTabs = useConsole((state) => state.isOnTabs)
  useRowInView(index)
  const post = content.posts[index]
  useEffect(() => {
    if (!post) select('postIndex', 0)
  }, [post, select])
  if (!post) return top

  const art = compact
    ? {width: f.width, height: 168}
    : {width: 362, height: f.height - 46 - f.hintHeight}

  return (
    <>
      {top}
      <div
        style={{
          position: 'absolute',
          inset: `46px 0 ${f.hintHeight}px`,
          display: 'flex',
          flexDirection: compact ? 'column' : 'row-reverse',
        }}
      >
        {/* No post has a picture: the list takes the room. */}
        {content.posts.some((item) => item.cover?.asset) ? (
          <div
            className="scr-fade"
            key={post._id}
            style={{position: 'relative', flex: 'none', overflow: 'hidden', ...art}}
          >
            <Cover eager project={post} {...art} />
          </div>
        ) : null}
        <Scroll style={{flex: 1, minWidth: 0, minHeight: 0}}>
          <div style={{padding: compact ? '10px 8px 16px' : '18px 14px 20px'}}>
            {content.posts.map((item, i) => {
              const selected = i === index
              return (
                <Tap
                  className={selected ? undefined : 'scr-row'}
                  dataRow={i}
                  key={item._id}
                  onTap={() => (selected ? openPage(postPath(item)) : select('postIndex', i))}
                  style={{
                    padding: compact ? 12 : 16,
                    borderRadius: 6,
                    boxShadow: selected && !isOnTabs ? `inset 0 0 0 2px ${C.accent}` : undefined,
                    color: selected ? C.ink : C.soft,
                  }}
                >
                  <div
                    style={{
                      fontSize: compact ? 17 : 20,
                      fontWeight: 600,
                      lineHeight: 1.25,
                      textWrap: 'balance',
                    }}
                  >
                    {item.title}
                  </div>
                  <div style={{marginTop: 6, fontSize: compact ? 12.5 : 13, color: C.label}}>
                    {postMeta(item)}
                  </div>
                  {selected && item.summary ? (
                    <div
                      className="scr-in"
                      style={{marginTop: 8, fontSize: compact ? 13 : 14, lineHeight: 1.5}}
                    >
                      {item.summary}
                    </div>
                  ) : null}
                </Tap>
              )
            })}
          </div>
        </Scroll>
      </div>
      <Hints
        fontSize={f.hintSize}
        gap={f.hintGap}
        height={f.hintHeight}
        items={[
          ['▲ ▼', 'Browse'],
          ['A', 'Read'],
        ]}
        tail={compact ? 'or tap' : 'or click anything'}
      />
    </>
  )
}
