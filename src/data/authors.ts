import type { Author } from '@/types'

export const AUTHORS: Author[] = [
  {
    id: 'author-maya',
    username: 'mayalin',
    name: 'Maya Lin',
    avatarColor: '#2563eb',
    bio: 'Staff frontend engineer writing about React architecture, type-safe design systems, and maintainable web applications.',
    role: 'Staff Frontend Engineer',
    location: 'Seattle, WA',
    joinedAt: '2024-03-14',
    followersCount: 12480,
    followingCount: 186,
    articlesCount: 42,
    socialLinks: {
      website: 'https://example.com/maya',
      github: 'https://github.com/mayalin',
      x: 'https://x.com/mayalin',
      linkedin: 'https://linkedin.com/in/mayalin',
    },
    publicationIds: ['pub-engineering-journal', 'pub-craft-ui'],
  },
  {
    id: 'author-devon',
    username: 'devonpatel',
    name: 'Devon Patel',
    avatarColor: '#0f766e',
    bio: 'Database engineer and systems writer focused on PostgreSQL internals, indexing strategies, and reliable backend APIs.',
    role: 'Principal Backend Engineer',
    location: 'Toronto, Canada',
    joinedAt: '2023-11-02',
    followersCount: 8920,
    followingCount: 94,
    articlesCount: 31,
    socialLinks: {
      website: 'https://example.com/devon',
      github: 'https://github.com/devonpatel',
      x: 'https://x.com/devonpatel',
    },
    publicationIds: ['pub-data-ledger'],
  },
  {
    id: 'author-claire',
    username: 'clairemoreau',
    name: 'Claire Moreau',
    avatarColor: '#4f46e5',
    bio: 'Design engineer exploring accessible UI primitives, motion choreography, and editorial typography on the web.',
    role: 'Design Engineer',
    location: 'Lyon, France',
    joinedAt: '2024-06-21',
    followersCount: 6340,
    followingCount: 215,
    articlesCount: 24,
    socialLinks: {
      website: 'https://example.com/claire',
      github: 'https://github.com/clairemoreau',
      linkedin: 'https://linkedin.com/in/clairemoreau',
    },
    publicationIds: ['pub-craft-ui'],
  },
  {
    id: 'author-omar',
    username: 'omarhassan',
    name: 'Omar Hassan',
    avatarColor: '#7c3aed',
    bio: 'Developer experience lead sharing notes on REST API design, SDK ergonomics, webhooks, and technical documentation.',
    role: 'Developer Experience Lead',
    location: 'London, UK',
    joinedAt: '2024-01-08',
    followersCount: 5190,
    followingCount: 142,
    articlesCount: 19,
    socialLinks: {
      github: 'https://github.com/omarhassan',
      x: 'https://x.com/omarhassan',
      linkedin: 'https://linkedin.com/in/omarhassan',
    },
    publicationIds: ['pub-engineering-journal'],
  },
]

export const CURRENT_USER = AUTHORS[0]

export function getAuthorById(id: string): Author | undefined {
  return AUTHORS.find((author) => author.id === id)
}

export function getAuthorByUsername(username: string): Author | undefined {
  const normalized = username.replace(/^@/, '').toLowerCase()
  return AUTHORS.find((author) => author.username.toLowerCase() === normalized)
}
