-- Migration 3: Row Level Security and least-privilege role grants
-- Uses TO anon / TO authenticated (never auth.role()), wraps auth.uid() in SELECT,
-- enforces USING + WITH CHECK on UPDATE, and avoids recursive RLS via private helpers.

-- Enable RLS on every application table
alter table public.profiles enable row level security;
alter table public.publications enable row level security;
alter table public.publication_members enable row level security;
alter table public.articles enable row level security;
alter table public.article_revisions enable row level security;
alter table public.categories enable row level security;
alter table public.tags enable row level security;
alter table public.article_tags enable row level security;

-- Tighten default Data API privileges explicitly
revoke all on table
  public.profiles,
  public.publications,
  public.publication_members,
  public.articles,
  public.article_revisions,
  public.categories,
  public.tags,
  public.article_tags
from anon, authenticated;

-- Minimum table grants (row access is still enforced by RLS below)
grant select on table
  public.profiles,
  public.publications,
  public.articles,
  public.categories,
  public.tags,
  public.article_tags
to anon;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.publications to authenticated;
grant select, insert, update, delete on table public.publication_members to authenticated;
grant select, insert, update, delete on table public.articles to authenticated;
grant select on table public.article_revisions to authenticated;
grant select, insert, update, delete on table public.categories to authenticated;
grant select, insert on table public.tags to authenticated;
grant select, insert, delete on table public.article_tags to authenticated;

-- ============================================================================
-- 1. profiles
-- ============================================================================
create policy "profiles_select_public"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ============================================================================
-- 2. publications
-- ============================================================================
create policy "publications_select_public"
  on public.publications
  for select
  to anon, authenticated
  using (true);

create policy "publications_insert_own"
  on public.publications
  for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "publications_update_owner_or_admin"
  on public.publications
  for update
  to authenticated
  using ((select private.has_publication_role(id, array['owner', 'admin'])))
  with check ((select private.has_publication_role(id, array['owner', 'admin'])));

create policy "publications_delete_owner"
  on public.publications
  for delete
  to authenticated
  using ((select private.has_publication_role(id, array['owner'])));

-- ============================================================================
-- 3. publication_members
-- ============================================================================
create policy "publication_members_select_self_or_member"
  on public.publication_members
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_publication_member(publication_id))
  );

create policy "publication_members_insert_owner_or_admin"
  on public.publication_members
  for insert
  to authenticated
  with check (
    (
      (select private.has_publication_role(publication_id, array['owner']))
      and role in ('admin', 'editor', 'author', 'contributor')
    )
    or (
      (select private.has_publication_role(publication_id, array['admin']))
      and role in ('editor', 'author', 'contributor')
    )
  );

create policy "publication_members_update_owner_or_admin"
  on public.publication_members
  for update
  to authenticated
  using (
    role <> 'owner'
    and (
      (select private.has_publication_role(publication_id, array['owner']))
      or (
        (select private.has_publication_role(publication_id, array['admin']))
        and role in ('editor', 'author', 'contributor')
      )
    )
  )
  with check (
    (
      (select private.has_publication_role(publication_id, array['owner']))
      and role in ('admin', 'editor', 'author', 'contributor')
    )
    or (
      (select private.has_publication_role(publication_id, array['admin']))
      and role in ('editor', 'author', 'contributor')
    )
  );

create policy "publication_members_delete_self_owner_or_admin"
  on public.publication_members
  for delete
  to authenticated
  using (
    role <> 'owner'
    and (
      user_id = (select auth.uid())
      or (select private.has_publication_role(publication_id, array['owner']))
      or (
        (select private.has_publication_role(publication_id, array['admin']))
        and role in ('editor', 'author', 'contributor')
      )
    )
  );

-- ============================================================================
-- 4. articles
-- ============================================================================
create policy "articles_select_public"
  on public.articles
  for select
  to anon, authenticated
  using (
    status = 'published'
    and visibility = 'public'
    and published_at is not null
    and published_at <= now()
  );

create policy "articles_select_author_or_editor"
  on public.articles
  for select
  to authenticated
  using (
    author_id = (select auth.uid())
    or (
      publication_id is not null
      and (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
    )
  );

create policy "articles_insert_authorized"
  on public.articles
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      publication_id is null
      or (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor', 'author']))
      or (
        (select private.has_publication_role(publication_id, array['contributor']))
        and status = 'draft'
      )
    )
  );

create policy "articles_update_authorized"
  on public.articles
  for update
  to authenticated
  using (
    author_id = (select auth.uid())
    or (
      publication_id is not null
      and (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
    )
  )
  with check (
    (
      publication_id is null
      and author_id = (select auth.uid())
    )
    or (
      publication_id is not null
      and (
        (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
        or (
          author_id = (select auth.uid())
          and (select private.has_publication_role(publication_id, array['author']))
        )
        or (
          author_id = (select auth.uid())
          and (select private.has_publication_role(publication_id, array['contributor']))
          and status = 'draft'
        )
      )
    )
  );

create policy "articles_delete_authorized"
  on public.articles
  for delete
  to authenticated
  using (
    (
      publication_id is null
      and author_id = (select auth.uid())
    )
    or (
      publication_id is not null
      and (
        (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
        or (author_id = (select auth.uid()) and status = 'draft')
      )
    )
  );

-- ============================================================================
-- 5. article_revisions (read-only for author & publication owner/admin/editor)
-- ============================================================================
create policy "article_revisions_select_authorized"
  on public.article_revisions
  for select
  to authenticated
  using ((select private.can_read_article_revision(article_id)));

-- ============================================================================
-- 6. categories (publication-specific)
-- ============================================================================
create policy "categories_select_public"
  on public.categories
  for select
  to anon, authenticated
  using (true);

create policy "categories_insert_publication_staff"
  on public.categories
  for insert
  to authenticated
  with check (
    (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
  );

create policy "categories_update_publication_staff"
  on public.categories
  for update
  to authenticated
  using (
    (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
  )
  with check (
    (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
  );

create policy "categories_delete_publication_staff"
  on public.categories
  for delete
  to authenticated
  using (
    (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
  );

-- ============================================================================
-- 7. tags
-- ============================================================================
create policy "tags_select_anon_public_only"
  on public.tags
  for select
  to anon
  using (
    exists (
      select 1
      from public.article_tags at
      where at.tag_id = tags.id
        and (select private.is_article_publicly_visible(at.article_id))
    )
  );

create policy "tags_select_authenticated"
  on public.tags
  for select
  to authenticated
  using (true);

create policy "tags_insert_authenticated"
  on public.tags
  for insert
  to authenticated
  with check (
    char_length(btrim(name)) between 1 and 50
    and slug ~ '^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$'
  );

-- ============================================================================
-- 8. article_tags
-- ============================================================================
create policy "article_tags_select_public"
  on public.article_tags
  for select
  to anon, authenticated
  using ((select private.is_article_publicly_visible(article_id)));

create policy "article_tags_select_authorized"
  on public.article_tags
  for select
  to authenticated
  using ((select private.can_manage_article_tags(article_id)));

create policy "article_tags_insert_authorized"
  on public.article_tags
  for insert
  to authenticated
  with check ((select private.can_manage_article_tags(article_id)));

create policy "article_tags_delete_authorized"
  on public.article_tags
  for delete
  to authenticated
  using ((select private.can_manage_article_tags(article_id)));
