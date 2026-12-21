import type { Publication } from '@/types'

export const PUBLICATIONS: Publication[] = [
  {
    id: 'pub-engineering-journal',
    slug: 'engineering-journal',
    name: 'Engineering Journal',
    tagline: 'Practical architecture notes from production web teams.',
    description:
      'Weekly long-form essays on frontend architecture, distributed APIs, performance profiling, and pragmatic engineering tradeoffs.',
    bannerUrl: '/images/banner-engineering.svg',
    accentColor: '#1d4ed8',
    initials: 'EJ',
    domain: 'engineering.bloggingplatform.dev',
    followersCount: 24300,
    articlesCount: 68,
    ownerId: 'author-maya',
    editorIds: ['author-maya', 'author-omar'],
    createdAt: '2024-02-10',
  },
  {
    id: 'pub-data-ledger',
    slug: 'data-ledger',
    name: 'Data Ledger',
    tagline: 'PostgreSQL, storage engines, and reliable backend systems.',
    description:
      'In-depth guides covering relational schema design, query planning, migrations, indexing, and operational excellence with Postgres.',
    bannerUrl: '/images/banner-data.svg',
    accentColor: '#0f766e',
    initials: 'DL',
    domain: 'data.bloggingplatform.dev',
    followersCount: 14750,
    articlesCount: 41,
    ownerId: 'author-devon',
    editorIds: ['author-devon'],
    createdAt: '2023-12-05',
  },
  {
    id: 'pub-craft-ui',
    slug: 'craft-and-ui',
    name: 'Craft & UI',
    tagline: 'Design systems, accessibility, and typography for builders.',
    description:
      'Notes from design engineers building durable component libraries, crisp editorial layouts, and inclusive web interfaces.',
    bannerUrl: '/images/banner-craft.svg',
    accentColor: '#4338ca',
    initials: 'CU',
    domain: 'craft.bloggingplatform.dev',
    followersCount: 11200,
    articlesCount: 33,
    ownerId: 'author-claire',
    editorIds: ['author-claire', 'author-maya'],
    createdAt: '2024-05-19',
  },
]

export function getPublicationById(id?: string): Publication | undefined {
  if (!id) return undefined
  return PUBLICATIONS.find((pub) => pub.id === id)
}

export function getPublicationBySlug(slug: string): Publication | undefined {
  return PUBLICATIONS.find((pub) => pub.slug === slug)
}
