import {defineArrayMember, defineField, defineType} from 'sanity'

export const post = defineType({
  name: 'post',
  title: 'Blog post',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Web address',
      type: 'slug',
      options: {source: 'title', maxLength: 96},
      description:
        'Click Generate to build this from the title. The post lives at /blog/ followed by this. Changing it after publishing breaks links people already have.',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'publishedAt',
      title: 'Date',
      type: 'date',
      description: 'The date shown on the post. Newest posts come first.',
      initialValue: () => new Date().toISOString().slice(0, 10),
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'summary',
      title: 'Short description',
      type: 'text',
      rows: 3,
      description: 'Shown in the list and in search results. Up to 160 characters.',
      validation: (rule) => rule.required().max(160),
    }),
    defineField({
      name: 'cover',
      title: 'Cover image',
      type: 'image',
      options: {hotspot: true},
      description: 'Shown beside the list, and when the link is shared. At least 1200×675 pixels.',
    }),
    defineField({
      name: 'body',
      title: 'Post',
      type: 'array',
      validation: (rule) => rule.required(),
      of: [
        defineArrayMember({
          type: 'block',
          styles: [
            {title: 'Normal', value: 'normal'},
            {title: 'Heading', value: 'h2'},
            {title: 'Small heading', value: 'h3'},
            {title: 'Quote', value: 'blockquote'},
          ],
          marks: {
            decorators: [
              {title: 'Bold', value: 'strong'},
              {title: 'Italic', value: 'em'},
              {title: 'Code', value: 'code'},
            ],
            annotations: [
              defineArrayMember({
                name: 'link',
                type: 'object',
                title: 'Link',
                fields: [
                  defineField({
                    name: 'href',
                    title: 'Address',
                    type: 'url',
                    description: 'A full address, or one on this site such as /shaders/lava.',
                    validation: (rule) =>
                      rule
                        .required()
                        .uri({allowRelative: true, scheme: ['http', 'https', 'mailto']}),
                  }),
                ],
              }),
            ],
          },
        }),
        defineArrayMember({
          type: 'image',
          options: {hotspot: true},
          fields: [
            defineField({
              name: 'alt',
              title: 'What it shows',
              type: 'string',
              description: 'Read out to people who cannot see the picture.',
              validation: (rule) => rule.required(),
            }),
            defineField({name: 'caption', title: 'Caption', type: 'string'}),
          ],
        }),
        defineArrayMember({
          name: 'codeBlock',
          title: 'Code',
          type: 'object',
          fields: [
            defineField({
              name: 'code',
              title: 'Code',
              type: 'text',
              rows: 12,
              validation: (rule) => rule.required(),
            }),
          ],
          preview: {
            select: {code: 'code'},
            prepare: ({code}) => ({title: code?.split('\n')[0] ?? 'Code', subtitle: 'Code'}),
          },
        }),
        defineArrayMember({
          name: 'simulation',
          title: 'Simulation',
          type: 'object',
          fields: [
            defineField({
              name: 'title',
              title: 'Title',
              type: 'string',
              validation: (rule) => rule.required(),
            }),
            defineField({
              name: 'path',
              title: 'Where the build is',
              type: 'string',
              description:
                'Put the web build in the project under public/simulations/, then write its address here, e.g. /simulations/boids/index.html',
              validation: (rule) =>
                rule.required().regex(/^\/simulations\/[\w./-]+$/, {
                  name: 'an address starting with /simulations/',
                }),
            }),
            defineField({
              name: 'poster',
              title: 'Picture before it runs',
              type: 'image',
              options: {hotspot: true},
            }),
            defineField({name: 'caption', title: 'Caption', type: 'string'}),
          ],
          preview: {select: {title: 'title', subtitle: 'path', media: 'poster'}},
        }),
      ],
    }),
  ],
  orderings: [
    {title: 'Newest first', name: 'dateDesc', by: [{field: 'publishedAt', direction: 'desc'}]},
  ],
  preview: {select: {title: 'title', subtitle: 'publishedAt', media: 'cover'}},
})
