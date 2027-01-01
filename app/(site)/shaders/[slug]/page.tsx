import type {Metadata} from 'next'
import {notFound} from 'next/navigation'

import {getContent, itemMetadata} from '@/app/(site)/content'
import {itemAt, shaderPath} from '@/components/console/routes'
import {ShaderLab} from '@/components/shader/ShaderLab'
import {readShaders} from '@/lab/github'

type Props = PageProps<'/shaders/[slug]'>

/** Built ahead; one pushed later is built on its first visit. */
export async function generateStaticParams() {
  const {shaders} = await readShaders()
  return shaders.map(({slug}) => ({slug}))
}

async function find({params}: Props) {
  const {slug} = await params
  const content = await getContent()
  const item = itemAt(`/shaders/${slug}`, content)
  return {content, shader: item && content.shaders[item.index]}
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const {content, shader} = await find(props)
  if (!shader) return {}
  return itemMetadata({
    title: shader.title,
    description: shader.summary,
    path: shaderPath(shader),
    image: shader.cover,
    name: content.settings?.fullName,
  })
}

export default async function ShaderPage(props: Props) {
  const {content, shader} = await find(props)
  if (!shader) notFound()
  // Keyed, so stepping to another shader starts from its published code.
  return <ShaderLab key={shader._id} shader={shader} shaders={content.shaders} />
}
