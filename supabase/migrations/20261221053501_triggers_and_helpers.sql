-- Migration 2: Trigger functions, database triggers, and private RLS helper functions
-- All privileged functions live in the unexposed `private` schema with search_path = ''.

-- 1. updated_at helper trigger
create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke execute on function private.set_updated_at() from public, anon, authenticated;

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create trigger trg_publications_updated_at
  before update on public.publications
  for each row execute function private.set_updated_at();

create trigger trg_articles_updated_at
  before update on public.articles
  for each row execute function private.set_updated_at();

-- 2. Automatic profile creation on auth.users signup (email/password & OAuth compatible)
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw_username text;
  v_base_username text;
  v_username text;
  v_display_name text;
  v_avatar_url text;
  v_attempt int := 0;
begin
  v_raw_username := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'user'
  );

  v_base_username := lower(regexp_replace(v_raw_username, '[^a-zA-Z0-9_-]', '', 'g'));
  v_base_username := regexp_replace(v_base_username, '^[_-]+|[_-]+$', '', 'g');
  v_base_username := left(v_base_username, 24);

  if char_length(v_base_username) < 3 then
    v_base_username := 'user_' || left(replace(new.id::text, '-', ''), 8);
  end if;

  v_username := v_base_username;

  while exists (select 1 from public.profiles p where p.username = v_username) loop
    v_attempt := v_attempt + 1;
    v_username := left(v_base_username, 23) || '_' || left(encode(extensions.gen_random_bytes(3), 'hex'), 6);
    if v_attempt > 10 then
      v_username := 'u_' || left(replace(new.id::text, '-', ''), 16);
      exit;
    end if;
  end loop;

  v_display_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Author'
  );
  v_display_name := left(v_display_name, 100);

  v_avatar_url := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'picture'), '')
  );
  if v_avatar_url is not null and v_avatar_url !~ '^https?://' then
    v_avatar_url := null;
  end if;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (new.id, v_username, v_display_name, v_avatar_url)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- 3. Automatically register publication owner in publication_members
create or replace function private.handle_new_publication()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.publication_members (publication_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (publication_id, user_id) do update set role = 'owner';

  return new;
end;
$$;

revoke execute on function private.handle_new_publication() from public, anon, authenticated;

create trigger on_publication_created
  after insert on public.publications
  for each row execute function private.handle_new_publication();

-- 4. Guard immutable ownership / authorship columns on UPDATE
create or replace function private.protect_publication_owner()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'Publication owner_id cannot be modified directly.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function private.protect_publication_owner() from public, anon, authenticated;

create trigger trg_publications_protect_owner
  before update on public.publications
  for each row execute function private.protect_publication_owner();

create or replace function private.protect_article_author()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.author_id is distinct from old.author_id then
    raise exception 'Article author_id cannot be modified.'
      using errcode = '42501';
  end if;

  if new.status = 'published' and new.published_at is null then
    new.published_at = now();
  end if;

  return new;
end;
$$;

revoke execute on function private.protect_article_author() from public, anon, authenticated;

create trigger trg_articles_protect_author
  before update on public.articles
  for each row execute function private.protect_article_author();

-- 5. Preserve previous title/content in article_revisions before updating an article
create or replace function private.save_article_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.title is distinct from new.title or old.content is distinct from new.content then
    insert into public.article_revisions (article_id, editor_id, title, content)
    values (
      old.id,
      coalesce((select auth.uid()), old.author_id),
      old.title,
      old.content
    );
  end if;
  return new;
end;
$$;

revoke execute on function private.save_article_revision() from public, anon, authenticated;

create trigger trg_articles_save_revision
  before update on public.articles
  for each row execute function private.save_article_revision();

-- 6. Non-recursive RLS helper functions (unexposed `private` schema)
-- Note: Each helper checks (select auth.uid()) internally and never accepts a user_id argument.

create or replace function private.publication_role(p_publication_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select pm.role
  from public.publication_members pm
  where pm.publication_id = p_publication_id
    and pm.user_id = (select auth.uid())
  limit 1;
$$;

create or replace function private.is_publication_member(p_publication_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.publication_members pm
    where pm.publication_id = p_publication_id
      and pm.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_publication_role(p_publication_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.publication_members pm
    where pm.publication_id = p_publication_id
      and pm.user_id = (select auth.uid())
      and pm.role = any (p_roles)
  );
$$;

create or replace function private.is_article_publicly_visible(p_article_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.articles a
    where a.id = p_article_id
      and a.status = 'published'
      and a.visibility = 'public'
      and a.published_at is not null
      and a.published_at <= now()
  );
$$;

create or replace function private.can_read_article_revision(p_article_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.articles a
    where a.id = p_article_id
      and (
        a.author_id = (select auth.uid())
        or (
          a.publication_id is not null
          and exists (
            select 1
            from public.publication_members pm
            where pm.publication_id = a.publication_id
              and pm.user_id = (select auth.uid())
              and pm.role in ('owner', 'admin', 'editor')
          )
        )
      )
  );
$$;

create or replace function private.can_manage_article_tags(p_article_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.articles a
    where a.id = p_article_id
      and (
        a.author_id = (select auth.uid())
        or (
          a.publication_id is not null
          and exists (
            select 1
            from public.publication_members pm
            where pm.publication_id = a.publication_id
              and pm.user_id = (select auth.uid())
              and pm.role in ('owner', 'admin', 'editor')
          )
        )
      )
  );
$$;

-- Revoke broad default EXECUTE and grant only the minimum needed for RLS policy evaluation.
revoke execute on function private.publication_role(uuid) from public, anon, authenticated;
revoke execute on function private.is_publication_member(uuid) from public, anon, authenticated;
revoke execute on function private.has_publication_role(uuid, text[]) from public, anon, authenticated;
revoke execute on function private.is_article_publicly_visible(uuid) from public, anon, authenticated;
revoke execute on function private.can_read_article_revision(uuid) from public, anon, authenticated;
revoke execute on function private.can_manage_article_tags(uuid) from public, anon, authenticated;

grant usage on schema private to anon, authenticated;
grant execute on function private.publication_role(uuid) to authenticated;
grant execute on function private.is_publication_member(uuid) to authenticated;
grant execute on function private.has_publication_role(uuid, text[]) to authenticated;
grant execute on function private.is_article_publicly_visible(uuid) to anon, authenticated;
grant execute on function private.can_read_article_revision(uuid) to authenticated;
grant execute on function private.can_manage_article_tags(uuid) to authenticated;
