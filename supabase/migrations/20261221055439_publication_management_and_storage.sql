-- Migration 5: Publication website_url, last-owner guard, secure create_publication RPC,
-- and Supabase Storage buckets + RLS policies.

-- 1. Add website_url to public.publications
alter table public.publications
  add column if not exists website_url text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'publications_website_url_format'
      and conrelid = 'public.publications'::regclass
  ) then
    alter table public.publications
      add constraint publications_website_url_format
      check (website_url is null or website_url ~ '^https?://');
  end if;
end $$;

-- 2. Defense-in-depth trigger preventing removal or demotion of the last owner
-- Allows cascade deletion when the parent publication itself is being deleted.
create or replace function private.protect_last_publication_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_remaining_owners int;
  v_pub_exists boolean;
begin
  if old.role <> 'owner' then
    return coalesce(new, old);
  end if;

  if tg_op = 'UPDATE' and new.role = 'owner' then
    return new;
  end if;

  select exists (
    select 1 from public.publications p where p.id = old.publication_id
  ) into v_pub_exists;

  if not v_pub_exists then
    return coalesce(new, old);
  end if;

  select count(*) into v_remaining_owners
  from public.publication_members pm
  where pm.publication_id = old.publication_id
    and pm.role = 'owner'
    and pm.id <> old.id;

  if v_remaining_owners = 0 then
    raise exception 'Cannot remove or demote the last owner of a publication.'
      using errcode = '42501';
  end if;

  return coalesce(new, old);
end;
$$;

revoke execute on function private.protect_last_publication_owner() from public, anon, authenticated;

drop trigger if exists trg_publication_members_protect_last_owner on public.publication_members;
create trigger trg_publication_members_protect_last_owner
  before update or delete on public.publication_members
  for each row execute function private.protect_last_publication_owner();

-- 3. Secure RPC to create a publication derived solely from auth.uid()
create or replace function public.create_publication(
  p_name text,
  p_slug text,
  p_description text default null,
  p_website_url text default null,
  p_logo_url text default null,
  p_cover_image_url text default null
)
returns public.publications
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_publication public.publications;
begin
  if v_user_id is null then
    raise exception 'Authentication required to create a publication.'
      using errcode = '42501';
  end if;

  insert into public.publications (
    owner_id,
    name,
    slug,
    description,
    website_url,
    logo_url,
    cover_image_url
  )
  values (
    v_user_id,
    btrim(p_name),
    lower(btrim(p_slug)),
    nullif(btrim(coalesce(p_description, '')), ''),
    nullif(btrim(coalesce(p_website_url, '')), ''),
    nullif(btrim(coalesce(p_logo_url, '')), ''),
    nullif(btrim(coalesce(p_cover_image_url, '')), '')
  )
  returning * into v_publication;

  return v_publication;
end;
$$;

revoke execute on function public.create_publication(text, text, text, text, text, text) from public, anon;
grant execute on function public.create_publication(text, text, text, text, text, text) to authenticated;

-- 4. Safe UUID parser for storage path checks
create or replace function private.safe_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

revoke execute on function private.safe_uuid(text) from public, anon;
grant execute on function private.safe_uuid(text) to authenticated;

-- 5. Supabase Storage buckets (raster images only to avoid inline SVG XSS risk)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('publication-assets', 'publication-assets', true, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('article-images', 'article-images', true, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 6. Storage RLS policies on storage.objects
create policy "avatars_select_public"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'avatars');

create policy "avatars_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars_update_own"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars_delete_own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "publication_assets_select_public"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'publication-assets');

create policy "publication_assets_insert_staff"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'publication-assets'
    and (select private.safe_uuid((storage.foldername(name))[1])) is not null
    and (select private.has_publication_role(
      private.safe_uuid((storage.foldername(name))[1]),
      array['owner', 'admin']
    ))
  );

create policy "publication_assets_update_staff"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'publication-assets'
    and (select private.safe_uuid((storage.foldername(name))[1])) is not null
    and (select private.has_publication_role(
      private.safe_uuid((storage.foldername(name))[1]),
      array['owner', 'admin']
    ))
  )
  with check (
    bucket_id = 'publication-assets'
    and (select private.safe_uuid((storage.foldername(name))[1])) is not null
    and (select private.has_publication_role(
      private.safe_uuid((storage.foldername(name))[1]),
      array['owner', 'admin']
    ))
  );

create policy "publication_assets_delete_staff"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'publication-assets'
    and (select private.safe_uuid((storage.foldername(name))[1])) is not null
    and (select private.has_publication_role(
      private.safe_uuid((storage.foldername(name))[1]),
      array['owner', 'admin']
    ))
  );

create policy "article_images_select_public"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'article-images');

create policy "article_images_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'article-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "article_images_update_own"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'article-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'article-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "article_images_delete_own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'article-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
