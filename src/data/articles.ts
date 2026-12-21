import type { Article } from '@/types'
import { getAuthorByUsername } from './authors'

export const ARTICLES: Article[] = [
  {
    id: 'art-1',
    slug: 'scaling-feature-based-react-architecture',
    title: 'Scaling Feature-Based React Applications Without Premature Complexity',
    subtitle: 'Practical boundaries for organizing routes, domain hooks, UI primitives, and API services as your team grows.',
    excerpt:
      'Most React codebases don’t slow down because of rendering overhead — they slow down because every feature leaks into every other folder. Here is a pragmatic structure that scales cleanly.',
    coverUrl: '/images/cover-react-architecture.svg',
    authorId: 'author-maya',
    publicationId: 'pub-engineering-journal',
    status: 'published',
    featured: true,
    trending: true,
    publishedAt: '2026-12-16',
    updatedAt: '2026-12-17',
    readingTimeMinutes: 8,
    tags: ['React', 'TypeScript', 'Architecture'],
    likesCount: 428,
    commentsCount: 39,
    bookmarksCount: 215,
    viewsCount: 18420,
    sections: [
      {
        id: 'sec-1',
        paragraphs: [
          'When a React application starts out, grouping files by technical role — all components in one folder, all hooks in another — feels effortless. By the time a dozen features share the same repository, finding every file required to change a single workflow turns into a scavenger hunt.',
          'A feature-based architecture flips the default axis. Instead of optimizing for file types, you optimize for cohesion: code that changes together lives together.',
        ],
      },
      {
        id: 'sec-2',
        heading: 'Keep the Application Shell Thin',
        paragraphs: [
          'Your top-level app layer should coordinate providers, layouts, and route registration rather than embedding business logic or feature UI. When routing stays declarative and isolated, adding an entire authenticated workspace becomes predictable.',
        ],
        bullets: [
          'Separate public editorial layouts from workspace and dashboard shells.',
          'Export shared UI primitives from a focused ui/ directory with zero domain imports.',
          'Keep data-fetching and external SDK clients isolated inside lib/ and service modules.',
        ],
      },
      {
        id: 'sec-3',
        heading: 'Example Route Guard Boundary',
        paragraphs: [
          'Even before authentication is wired up, modeling the route boundary cleanly ensures pages never need to duplicate redirect logic later.',
        ],
        code: {
          language: 'tsx',
          snippet: `export function RequireAuth() {
  const { isAuthenticated } = useSession()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}`,
        },
        quote:
          'Good folder boundaries do not prevent change — they make the blast radius of every change immediately obvious.',
      },
      {
        id: 'sec-4',
        heading: 'Start Simple, Extract When Repeated',
        paragraphs: [
          'Avoid creating deep abstractions on day one. Let a component live inside its feature until a second feature genuinely needs it. At that point, promote it into shared components with a clear, minimal prop surface.',
        ],
      },
    ],
  },
  {
    id: 'art-2',
    slug: 'postgresql-indexing-patterns-for-multi-user-blogs',
    title: 'PostgreSQL Indexing Patterns for High-Read Publishing Platforms',
    subtitle: 'Choosing composite indexes, partial indexes, and full-text search vectors that keep feeds fast under load.',
    excerpt:
      'Public feeds, author archives, and tag pages each query your articles table differently. Learn how to pair partial and composite indexes without over-indexing writes.',
    coverUrl: '/images/cover-postgres.svg',
    authorId: 'author-devon',
    publicationId: 'pub-data-ledger',
    status: 'published',
    featured: true,
    trending: true,
    publishedAt: '2026-12-14',
    updatedAt: '2026-12-14',
    readingTimeMinutes: 10,
    tags: ['PostgreSQL', 'Architecture', 'Performance'],
    likesCount: 362,
    commentsCount: 28,
    bookmarksCount: 289,
    viewsCount: 15640,
    sections: [
      {
        id: 'sec-1',
        paragraphs: [
          'A blogging platform is overwhelmingly read-heavy on the public side, yet drafts and editor saves demand fast, predictable writes. That asymmetry makes partial indexes one of the highest-leverage tools in PostgreSQL.',
        ],
      },
      {
        id: 'sec-2',
        heading: 'Index Only Published Rows for Public Feeds',
        paragraphs: [
          'Drafts and archived posts should never bloat the index backing your homepage feed. Filtering them directly in the index predicate keeps memory usage tight and scans fast.',
        ],
        code: {
          language: 'sql',
          snippet: `create index idx_articles_published_feed
  on articles (published_at desc)
  where status = 'published';`,
        },
      },
      {
        id: 'sec-3',
        heading: 'Measure Before Adding More Indexes',
        paragraphs: [
          'Every index speeds up a read pattern while adding work to inserts and updates. Use EXPLAIN (ANALYZE, BUFFERS) against realistic seed data before shipping a new migration.',
        ],
      },
    ],
  },
  {
    id: 'art-3',
    slug: 'designing-calm-editorial-design-systems',
    title: 'Designing Calm Editorial UIs With Tokenized Component Primitives',
    subtitle: 'How typography scale, spacing rhythm, and restraint in color help readers stay focused on long-form writing.',
    excerpt:
      'Long-form reading interfaces succeed when the chrome steps out of the way. Here is a practical token system built around contrast, measure, and composable UI primitives.',
    coverUrl: '/images/cover-design-systems.svg',
    authorId: 'author-claire',
    publicationId: 'pub-craft-ui',
    status: 'published',
    trending: true,
    publishedAt: '2026-12-12',
    updatedAt: '2026-12-13',
    readingTimeMinutes: 7,
    tags: ['Design Systems', 'React', 'Writing'],
    likesCount: 295,
    commentsCount: 21,
    bookmarksCount: 174,
    viewsCount: 11890,
    sections: [
      {
        id: 'sec-1',
        paragraphs: [
          'Great reading platforms share a quiet confidence. Rather than competing with an article’s headline and prose, navigation, badges, and buttons rely on clear hierarchy and subtle surface shifts.',
        ],
      },
      {
        id: 'sec-2',
        heading: 'Three Rules for Readable Article Layouts',
        bullets: [
          'Keep prose lines between 62 and 72 characters for comfortable scanning.',
          'Reserve saturated accent colors for primary actions and active navigation cues.',
          'Use consistent semantic tokens for surfaces, muted captions, and hairline borders.',
        ],
        paragraphs: [
          'When both the public reading experience and the authenticated writing dashboard draw from the same CSS custom properties, moving between reading and writing feels seamless.',
        ],
      },
    ],
  },
  {
    id: 'art-4',
    slug: 'ergonomic-rest-apis-for-automated-publishing',
    title: 'Designing Ergonomic REST APIs for Automated Blog Publishing',
    subtitle: 'Idempotency keys, scoped tokens, clear error envelopes, and predictable pagination for headless publishing workflows.',
    excerpt:
      'Authors increasingly publish from CI pipelines, Obsidian plugins, and custom CMS scripts. Here is how to design a publishing API developers genuinely enjoy integrating.',
    coverUrl: '/images/cover-api-design.svg',
    authorId: 'author-omar',
    publicationId: 'pub-engineering-journal',
    status: 'published',
    trending: true,
    publishedAt: '2026-12-10',
    updatedAt: '2026-12-11',
    readingTimeMinutes: 9,
    tags: ['API Design', 'Architecture', 'TypeScript'],
    likesCount: 241,
    commentsCount: 17,
    bookmarksCount: 158,
    viewsCount: 9730,
    sections: [
      {
        id: 'sec-1',
        paragraphs: [
          'Automated publishing workflows fail in subtle ways: network retries create duplicate posts, overly broad tokens raise security concerns, and opaque 400 errors waste hours of debugging.',
        ],
      },
      {
        id: 'sec-2',
        heading: 'Use Least-Privilege Scoped Tokens',
        paragraphs: [
          'Separate read scopes from write and publish scopes so external integrations can draft articles safely without gaining permission to modify account settings or delete published posts.',
        ],
        code: {
          language: 'json',
          snippet: `{
  "title": "Release Notes: v2.4",
  "status": "draft",
  "publicationId": "pub_01H9...",
  "tags": ["changelog", "api"]
}`,
        },
      },
    ],
  },
  {
    id: 'art-5',
    slug: 'core-web-vitals-checklist-for-content-sites',
    title: 'A Pragmatic Core Web Vitals Checklist for Content-Heavy Web Apps',
    subtitle: 'Trim layout shifts, optimize cover images, and keep client bundles lean without sacrificing interactivity.',
    excerpt:
      'Fast first paints and zero layout shift matter deeply when readers click in from search or social feeds. Focus on these five high-impact habits first.',
    coverUrl: '/images/cover-web-performance.svg',
    authorId: 'author-maya',
    publicationId: 'pub-engineering-journal',
    status: 'published',
    publishedAt: '2026-12-06',
    updatedAt: '2026-12-06',
    readingTimeMinutes: 6,
    tags: ['Performance', 'React', 'Architecture'],
    likesCount: 184,
    commentsCount: 12,
    bookmarksCount: 112,
    viewsCount: 8410,
    sections: [
      {
        id: 'sec-1',
        paragraphs: [
          'Performance regressions rarely come from a single huge mistake; they accumulate through unsized cover images, oversized icon barrels, and eager route imports.',
        ],
        bullets: [
          'Reserve explicit aspect ratios on every article cover and publication banner.',
          'Lazy-load rich-text editors and heavy analytics views outside the public bundle.',
          'Audit bundle composition after adding any new UI or markdown dependency.',
        ],
      },
    ],
  },
  {
    id: 'art-6',
    slug: 'writing-technical-articles-engineers-finish',
    title: 'How to Structure Technical Articles That Engineers Actually Finish Reading',
    subtitle: 'Lead with the problem, show concrete trade-offs, and keep every code snippet earned.',
    excerpt:
      'Technical depth alone does not guarantee engagement. A clear narrative arc helps readers grasp your ideas quickly and remember them weeks later.',
    coverUrl: '/images/cover-technical-writing.svg',
    authorId: 'author-claire',
    publicationId: 'pub-craft-ui',
    status: 'published',
    publishedAt: '2026-12-02',
    updatedAt: '2026-12-02',
    readingTimeMinutes: 5,
    tags: ['Writing', 'Design Systems'],
    likesCount: 217,
    commentsCount: 24,
    bookmarksCount: 141,
    viewsCount: 7260,
    sections: [
      {
        id: 'sec-1',
        paragraphs: [
          'Readers arrive with limited attention and a concrete problem in mind. Show them why the topic matters in the first two paragraphs before unpacking the implementation details.',
        ],
        quote: 'Every heading should read like a promise that the next two paragraphs keep.',
      },
    ],
  },
  {
    id: 'art-7',
    slug: 'migrating-monolithic-types-to-strict-typescript',
    title: 'Incremental Strategies for Adopting TypeScript Strict Mode',
    subtitle: 'Turning on strictNullChecks and noUncheckedIndexedAccess across an existing React workspace without halting delivery.',
    excerpt:
      'Strict mode pays off immediately when catching edge cases at compile time. Here is a staged rollout checklist your team can apply pull request by pull request.',
    coverUrl: '/images/cover-react-architecture.svg',
    authorId: 'author-maya',
    publicationId: 'pub-engineering-journal',
    status: 'draft',
    publishedAt: '2026-12-19',
    updatedAt: '2026-12-20',
    readingTimeMinutes: 7,
    tags: ['TypeScript', 'React'],
    likesCount: 0,
    commentsCount: 0,
    bookmarksCount: 0,
    viewsCount: 0,
    sections: [
      {
        id: 'sec-1',
        paragraphs: [
          'Draft outline covering strict compiler flags, boundary validation, and gradual adoption patterns.',
        ],
      },
    ],
  },
  {
    id: 'art-8',
    slug: 'webhook-delivery-retries-and-signatures',
    title: 'Building Reliable Webhook Delivery With Signed Payloads and Backoff',
    subtitle: 'Designing event envelopes, HMAC verification helpers, and dead-letter visibility for platform developers.',
    excerpt:
      'Draft notes on designing predictable webhook deliveries for publication events such as article.published and article.updated.',
    coverUrl: '/images/cover-api-design.svg',
    authorId: 'author-maya',
    publicationId: 'pub-engineering-journal',
    status: 'draft',
    publishedAt: '2026-12-18',
    updatedAt: '2026-12-19',
    readingTimeMinutes: 6,
    tags: ['API Design', 'Architecture'],
    likesCount: 0,
    commentsCount: 0,
    bookmarksCount: 0,
    viewsCount: 0,
    sections: [
      {
        id: 'sec-1',
        paragraphs: [
          'Draft outline covering webhook payload versioning, retry schedules, and signature headers.',
        ],
      },
    ],
  },
]

export const PUBLISHED_ARTICLES = ARTICLES.filter((a) => a.status === 'published')
export const DRAFT_ARTICLES = ARTICLES.filter((a) => a.status === 'draft')

export function getArticleByAuthorAndSlug(username: string, slug: string): Article | undefined {
  const author = getAuthorByUsername(username)
  if (!author) return undefined
  return ARTICLES.find(
    (article) =>
      article.authorId === author.id &&
      article.slug === slug &&
      article.status === 'published',
  )
}

export function getArticlesByAuthor(authorId: string, includeDrafts = false): Article[] {
  return ARTICLES.filter(
    (article) => article.authorId === authorId && (includeDrafts || article.status === 'published'),
  )
}

export function getArticlesByPublication(publicationId: string): Article[] {
  return PUBLISHED_ARTICLES.filter((article) => article.publicationId === publicationId)
}

export function getRelatedArticles(article: Article, limit = 3): Article[] {
  return PUBLISHED_ARTICLES.filter((candidate) => candidate.id !== article.id)
    .map((candidate) => ({
      article: candidate,
      score: candidate.tags.filter((tag) => article.tags.includes(tag)).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.article)
}
