-- Migration 8: PostgreSQL Full-Text Search, persistent slug redirects,
-- and exact-match direct lookup for unlisted published articles.

create or replace function private.extract_tiptap_text(p_doc jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    array_to_string(
      array(
        select jsonb_array_elements_text(
          jsonb_path_query_array(coalesce(p_doc, '{}'::jsonb), '$.**.text')
        )
      ),
      ' '
    ),
    ''
  );
$$;

revoke execute on function private.extract_tiptap_text(jsonb) from public, anon, authenticated;

alter table public.articles
  add column if not exists search_vector tsvector;

create or replace function private.update_article_search_vector()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.search_vector :=
    setweight(to_tsvector('english', coalesce(new.title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(new.excerpt, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(private.extract_tiptap_text(new.content), '')), 'C');
  return new;
end;
$$;

revoke execute on function private.update_article_search_vector() from public, anon, authenticated;

drop trigger if exists trg_articles_search_vector on public.articles;
create trigger trg_articles_search_vector
  before insert or update of title, excerpt, content on public.articles
  for each row execute function private.update_article_search_vector();

update public.articles
set search_vector =
  setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
  setweight(to_tsvector('english', coalesce(excerpt, '')), 'B') ||
  setweight(to_tsvector('english', coalesce(private.extract_tiptap_text(content), '')), 'C')
where search_vector is null;

create index if not exists idx_articles_search_vector
  on public.articles using gin (search_vector)
  where status = 'published' and visibility = 'public';

create table if not exists public.article_slug_redirects (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  old_slug text not null,
  author_id uuid not null references public.profiles (id) on delete cascade,
  publication_id uuid references public.publications (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint article_slug_redirects_format check (
    old_slug ~ '^[a-z0-9](?:[a-z0-9-]{0,198}[a-z0-9])?$'
  )
);

create unique index if not exists idx_redirects_unique_author_slug
  on public.article_slug_redirects (author_id, old_slug)
  where publication_id is null;

create unique index if not exists idx_redirects_unique_publication_slug
  on public.article_slug_redirects (publication_id, old_slug)
  where publication_id is not null;

create index if not exists idx_redirects_article_id
  on public.article_slug_redirects (article_id);

alter table public.article_slug_redirects enable row level security;

revoke all on table public.article_slug_redirects from anon, authenticated;
grant select on table public.article_slug_redirects to anon, authenticated;

create policy "article_slug_redirects_select_public"
  on public.article_slug_redirects
  for select
  to anon, authenticated
  using ((select private.is_article_publicly_visible(article_id)));

create or replace function private.record_article_slug_redirect()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.publication_id is null then
    delete from public.article_slug_redirects
    where publication_id is null
      and author_id = new.author_id
      and old_slug = new.slug;
  else
    delete from public.article_slug_redirects
    where publication_id = new.publication_id
      and old_slug = new.slug;
  end if;

  if old.status = 'published' and old.slug is distinct from new.slug then
    if old.publication_id is null then
      insert into public.article_slug_redirects (article_id, old_slug, author_id, publication_id)
      values (old.id, old.slug, old.author_id, null)
      on conflict (author_id, old_slug) where publication_id is null
      do update set article_id = excluded.article_id, created_at = now();
    else
      insert into public.article_slug_redirects (article_id, old_slug, author_id, publication_id)
      values (old.id, old.slug, old.author_id, old.publication_id)
      on conflict (publication_id, old_slug) where publication_id is not null
      do update set article_id = excluded.article_id, created_at = now();
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function private.record_article_slug_redirect() from public, anon, authenticated;

drop trigger if exists trg_articles_slug_redirect on public.articles;
create trigger trg_articles_slug_redirect
  after update of slug, publication_id on public.articles
  for each row execute function private.record_article_slug_redirect();

create or replace function public.get_unlisted_article_by_slug(
  p_scope text,
  p_namespace text,
  p_slug text
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id,
    'title', a.title,
    'slug', a.slug,
    'excerpt', a.excerpt,
    'content', a.content,
    'cover_image_url', a.cover_image_url,
    'seo_title', a.seo_title,
    'seo_description', a.seo_description,
    'canonical_url', a.canonical_url,
    'visibility', a.visibility,
    'published_at', a.published_at,
    'updated_at', a.updated_at,
    'author', jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'display_name', p.display_name,
      'bio', p.bio,
      'avatar_url', p.avatar_url,
      'website_url', p.website_url
    ),
    'publication', case when pub.id is not null then jsonb_build_object(
      'id', pub.id,
      'name', pub.name,
      'slug', pub.slug,
      'description', pub.description,
      'logo_url', pub.logo_url,
      'website_url', pub.website_url
    ) else null end,
    'category', case when cat.id is not null then jsonb_build_object(
      'id', cat.id,
      'name', cat.name,
      'slug', cat.slug
    ) else null end,
    'tags', coalesce((
      select jsonb_agg(jsonb_build_object('name', t.name, 'slug', t.slug) order by t.name)
      from public.article_tags at
      join public.tags t on t.id = at.tag_id
      where at.article_id = a.id
    ), '[]'::jsonb)
  )
  from public.articles a
  join public.profiles p on p.id = a.author_id
  left join public.publications pub on pub.id = a.publication_id
  left join public.categories cat on cat.id = a.category_id
  where a.status = 'published'
    and a.visibility = 'unlisted'
    and a.published_at is not null
    and a.published_at <= now()
    and a.slug = lower(btrim(coalesce(p_slug, '')))
    and (
      (p_scope = 'author' and p.username = lower(btrim(coalesce(p_namespace, ''))))
      or (p_scope = 'publication' and pub.slug = lower(btrim(coalesce(p_namespace, ''))))
    )
  limit 1;
$$;

revoke execute on function public.get_unlisted_article_by_slug(text, text, text) from public;
grant execute on function public.get_unlisted_article_by_slug(text, text, text) to anon, authenticated;
