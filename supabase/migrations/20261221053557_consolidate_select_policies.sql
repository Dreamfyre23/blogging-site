-- Migration 4: Consolidate overlapping permissive SELECT policies
-- Eliminates duplicate per-role SELECT policy evaluations for `authenticated`.

-- 1. articles: split anon public policy from combined authenticated policy
drop policy "articles_select_public" on public.articles;
drop policy "articles_select_author_or_editor" on public.articles;

create policy "articles_select_anon_public"
  on public.articles
  for select
  to anon
  using (
    status = 'published'
    and visibility = 'public'
    and published_at is not null
    and published_at <= now()
  );

create policy "articles_select_authenticated"
  on public.articles
  for select
  to authenticated
  using (
    (
      status = 'published'
      and visibility = 'public'
      and published_at is not null
      and published_at <= now()
    )
    or author_id = (select auth.uid())
    or (
      publication_id is not null
      and (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
    )
  );

-- 2. article_tags: split anon public policy from combined authenticated policy
drop policy "article_tags_select_public" on public.article_tags;
drop policy "article_tags_select_authorized" on public.article_tags;

create policy "article_tags_select_anon_public"
  on public.article_tags
  for select
  to anon
  using ((select private.is_article_publicly_visible(article_id)));

create policy "article_tags_select_authenticated"
  on public.article_tags
  for select
  to authenticated
  using (
    (select private.is_article_publicly_visible(article_id))
    or (select private.can_manage_article_tags(article_id))
  );
