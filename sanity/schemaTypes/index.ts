import type {SchemaTypeDefinition} from 'sanity'

import {post} from './post'
import {project} from './project'
import {siteSettings} from './siteSettings'
import {socialLink} from './socialLink'
import {timelineEntry} from './timelineEntry'

export const schemaTypes: SchemaTypeDefinition[] = [
  siteSettings,
  socialLink,
  project,
  post,
  timelineEntry,
]
