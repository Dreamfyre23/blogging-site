-- Migration 1: Core schema for Blogging Platform
-- Creates private schema for internal helpers/triggers and all core public tables.

create schema if not exists private;
revoke all on schema private from public;

-- 1. profiles (1:1 with auth.users)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text not null,
  bio text,
  avatar_url text,
  website_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_unique unique (username),
  constraint profiles_username_format check (
    username ~ '^[a-z0-9](?:[a-z0-9_-]{1,28}[a-z0-9])$'
  ),
  constraint profiles_display_name_length check (
    char_length(btrim(display_name)) between 1 and 100
  ),
  constraint profiles_bio_length check (
    bio is null or char_length(bio) <= 500
  ),
  constraint profiles_avatar_url_format check (
    avatar_url is null or avatar_url ~ '^https?://'
  ),
  constraint profiles_website_url_format check (
    website_url is null or website_url ~ '^https?://'
  )
);

-- 2. publications (multiple per user)
create table public.publications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  slug text not null,
  description text,
  logo_url text,
  cover_image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint publications_slug_unique unique (slug),
  constraint publications_name_length check (
    char_length(btrim(name)) between 1 and 120
  ),
  constraint publications_slug_format check (
    slug ~ '^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$'
  ),
  constraint publications_description_length check (
    description is null or char_length(description) <= 600
  ),
  constraint publications_logo_url_format check (
    logo_url is null or logo_url ~ '^https?://'
  ),
  constraint publications_cover_image_url_format check (
    cover_image_url is null or cover_image_url ~ '^https?://'
  )
);

create index idx_publications_owner_id
  on public.publications (owner_id);

-- 3. publication_members (roles & membership)
create table public.publication_members (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references public.publications (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null,
  joined_at timestamptz not null default now(),
  constraint publication_members_unique unique (publication_id, user_id),
  constraint publication_members_role_check check (
    role in ('owner', 'admin', 'editor', 'author', 'contributor')
  )
);

create index idx_publication_members_user_id
  on public.publication_members (user_id);

create index idx_publication_members_publication_role
  on public.publication_members (publication_id, role);

-- 4. articles (independent or publication-owned)
create table public.articles (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  publication_id uuid references public.publications (id) on delete set null,
  title text not null,
  slug text not null,
  excerpt text,
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  status text not null default 'draft',
  visibility text not null default 'public',
  cover_image_url text,
  seo_title text,
  seo_description text,
  canonical_url text,
  published_at timestamptz,
  scheduled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint articles_title_length check (
    char_length(btrim(title)) between 1 and 200
  ),
  constraint articles_slug_format check (
    slug ~ '^[a-z0-9](?:[a-z0-9-]{0,198}[a-z0-9])?$'
  ),
  constraint articles_excerpt_length check (
    excerpt is null or char_length(excerpt) <= 600
  ),
  constraint articles_content_is_object check (
    jsonb_typeof(content) = 'object'
  ),
  constraint articles_status_check check (
    status in ('draft', 'published', 'scheduled', 'archived')
  ),
  constraint articles_visibility_check check (
    visibility in ('public', 'unlisted')
  ),
  constraint articles_cover_image_url_format check (
    cover_image_url is null or cover_image_url ~ '^https?://'
  ),
  constraint articles_seo_title_length check (
    seo_title is null or char_length(seo_title) <= 160
  ),
  constraint articles_seo_description_length check (
    seo_description is null or char_length(seo_description) <= 320
  ),
  constraint articles_canonical_url_format check (
    canonical_url is null or canonical_url ~ '^https?://'
  ),
  constraint articles_published_at_required check (
    status <> 'published' or published_at is not null
  ),
  constraint articles_scheduled_at_required check (
    status <> 'scheduled' or scheduled_at is not null
  )
);

-- Slug uniqueness: scoped to author for independent articles, to publication otherwise
create unique index idx_articles_unique_author_slug
  on public.articles (author_id, slug)
  where publication_id is null;

create unique index idx_articles_unique_publication_slug
  on public.articles (publication_id, slug)
  where publication_id is not null;

-- Common query and RLS indexes
create index idx_articles_author_id
  on public.articles (author_id);

create index idx_articles_publication_id
  on public.articles (publication_id);

create index idx_articles_status
  on public.articles (status);

create index idx_articles_published_at
  on public.articles (published_at desc nulls last);

create index idx_articles_public_feed
  on public.articles (published_at desc)
  where status = 'published' and visibility = 'public';

create index idx_articles_publication_public_feed
  on public.articles (publication_id, published_at desc)
  where status = 'published' and visibility = 'public' and publication_id is not null;

create index idx_articles_scheduled_due
  on public.articles (scheduled_at)
  where status = 'scheduled';

-- 5. article_revisions (immutable revision history)
create table public.article_revisions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  editor_id uuid references public.profiles (id) on delete set null,
  title text not null,
  content jsonb not null,
  created_at timestamptz not null default now(),
  constraint article_revisions_content_is_object check (
    jsonb_typeof(content) = 'object'
  )
);

create index idx_article_revisions_article_created
  on public.article_revisions (article_id, created_at desc);

create index idx_article_revisions_editor_id
  on public.article_revisions (editor_id);

-- 6. categories (publication-specific)
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references public.publications (id) on delete cascade,
  name text not null,
  slug text not null,
  description text,
  created_at timestamptz not null default now(),
  constraint categories_publication_slug_unique unique (publication_id, slug),
  constraint categories_name_length check (
    char_length(btrim(name)) between 1 and 80
  ),
  constraint categories_slug_format check (
    slug ~ '^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$'
  ),
  constraint categories_description_length check (
    description is null or char_length(description) <= 300
  )
);

-- 7. tags (global normalized tags)
create table public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null,
  created_at timestamptz not null default now(),
  constraint tags_slug_unique unique (slug),
  constraint tags_name_length check (
    char_length(btrim(name)) between 1 and 50
  ),
  constraint tags_slug_format check (
    slug ~ '^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$'
  )
);

-- 8. article_tags (many-to-many join)
create table public.article_tags (
  article_id uuid not null references public.articles (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (article_id, tag_id)
);

create index idx_article_tags_tag_id
  on public.article_tags (tag_id);
