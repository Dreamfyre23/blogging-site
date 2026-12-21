-- Migration 11: Remote MCP OAuth 2.1 Authorization Server + Shared Execution Engine

-- ============================================================================
-- 1. OAuth 2.1 Tables
-- ============================================================================

create table public.oauth_clients (
  id uuid primary key default gen_random_uuid(),
  client_id text not null unique,
  client_secret_hash text,
  client_name text not null,
  redirect_uris text[] not null,
  grant_types text[] not null default array['authorization_code', 'refresh_token']::text[],
  token_endpoint_auth_method text not null default 'none',
  created_at timestamptz not null default now(),
  constraint oauth_clients_id_format check (client_id ~ '^bp_client_[A-Za-z0-9_-]{12,64}$'),
  constraint oauth_clients_name_len check (char_length(btrim(client_name)) between 1 and 120),
  constraint oauth_clients_redirects_nonempty check (cardinality(redirect_uris) between 1 and 20),
  constraint oauth_clients_auth_method check (token_endpoint_auth_method in ('none', 'client_secret_post'))
);

create table public.oauth_authorization_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  client_id text not null references public.oauth_clients (client_id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  scopes text[] not null,
  resource text,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint oauth_codes_hash_format check (code_hash ~ '^[0-9a-f]{64}$'),
  constraint oauth_codes_scopes_valid check (
    cardinality(scopes) >= 1
    and scopes <@ array[
      'articles:read', 'articles:write', 'articles:publish',
      'media:write', 'publications:read', 'profile:read'
    ]::text[]
  )
);

create index idx_oauth_codes_expires_at on public.oauth_authorization_codes (expires_at);

create table public.oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  client_id text not null references public.oauth_clients (client_id) on delete cascade,
  access_token_hash text not null unique,
  refresh_token_hash text unique,
  token_prefix text not null,
  scopes text[] not null,
  resource text,
  expires_at timestamptz not null,
  refresh_expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint oauth_tokens_access_hash_format check (access_token_hash ~ '^[0-9a-f]{64}$'),
  constraint oauth_tokens_refresh_hash_format check (refresh_token_hash is null or refresh_token_hash ~ '^[0-9a-f]{64}$'),
  constraint oauth_tokens_scopes_valid check (
    cardinality(scopes) >= 1
    and scopes <@ array[
      'articles:read', 'articles:write', 'articles:publish',
      'media:write', 'publications:read', 'profile:read'
    ]::text[]
  )
);

create index idx_oauth_tokens_user_created on public.oauth_tokens (user_id, created_at desc);
create index idx_oauth_tokens_active_access on public.oauth_tokens (access_token_hash) where revoked_at is null;
create index idx_oauth_tokens_active_refresh on public.oauth_tokens (refresh_token_hash) where revoked_at is null and refresh_token_hash is not null;

-- ============================================================================
-- 2. RLS & Column-Level Least Privilege
-- ============================================================================

alter table public.oauth_clients enable row level security;
alter table public.oauth_authorization_codes enable row level security;
alter table public.oauth_tokens enable row level security;

revoke all on table
  public.oauth_clients,
  public.oauth_authorization_codes,
  public.oauth_tokens
from public, anon, authenticated;

-- Authenticated users can read only client_id + client_name for clients they authorized
grant select (client_id, client_name) on table public.oauth_clients to authenticated;

create policy "oauth_clients_select_authorized"
  on public.oauth_clients for select to authenticated
  using (
    exists (
      select 1 from public.oauth_tokens ot
      where ot.client_id = oauth_clients.client_id
        and ot.user_id = (select auth.uid())
    )
  );

-- Authenticated users can inspect metadata and revoke/delete their own OAuth grants (hashes hidden)
grant select (id, user_id, client_id, token_prefix, scopes, resource, expires_at, last_used_at, revoked_at, created_at)
  on table public.oauth_tokens to authenticated;
grant update (revoked_at) on table public.oauth_tokens to authenticated;
grant delete on table public.oauth_tokens to authenticated;

create policy "oauth_tokens_select_own"
  on public.oauth_tokens for select to authenticated
  using (user_id = (select auth.uid()));

create policy "oauth_tokens_update_own"
  on public.oauth_tokens for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "oauth_tokens_delete_own"
  on public.oauth_tokens for delete to authenticated
  using (user_id = (select auth.uid()));

-- ============================================================================
-- 3. Update Scope Mapping + Cleanup + Shared Execution Core
-- ============================================================================

create or replace function private.api_required_scope(p_action text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_action
    when 'profile.get' then 'profile:read'
    when 'account.permissions' then 'profile:read'
    when 'publications.list' then 'publications:read'
    when 'publications.get' then 'publications:read'
    when 'publications.members' then 'publications:read'
    when 'articles.list' then 'articles:read'
    when 'articles.get' then 'articles:read'
    when 'tags.list' then 'articles:read'
    when 'seo.get' then 'articles:read'
    when 'media.list' then 'articles:read'
    when 'articles.create' then 'articles:write'
    when 'articles.update' then 'articles:write'
    when 'articles.delete' then 'articles:write'
    when 'seo.update' then 'articles:write'
    when 'media.set_cover' then 'articles:write'
    when 'articles.publish' then 'articles:publish'
    when 'articles.unpublish' then 'articles:publish'
    when 'articles.schedule' then 'articles:publish'
    when 'media.prepare' then 'media:write'
    when 'log.record' then 'media:write'
    else null
  end;
$$;

revoke execute on function private.api_required_scope(text) from public, anon, authenticated;

create or replace function private.cleanup_api_ephemera()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.api_rate_limits where window_start < now() - interval '1 hour';
  delete from public.api_idempotency_keys where expires_at < now();
  delete from public.api_request_logs where created_at < now() - interval '90 days';
  delete from public.oauth_authorization_codes where expires_at < now() - interval '1 day';
  delete from public.oauth_tokens
  where (revoked_at is not null and revoked_at < now() - interval '30 days')
     or (expires_at < now() - interval '30 days' and (refresh_expires_at is null or refresh_expires_at < now() - interval '30 days'));
end;
$$;

revoke execute on function private.cleanup_api_ephemera() from public, anon, authenticated;

create or replace function private.execute_user_action(
  p_user_id uuid,
  p_scopes text[],
  p_action text,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_data jsonb := null;
  v_pagination jsonb := null;
  v_status integer := 200;
  v_error_code text := null;
  v_error_message text := null;
  v_article public.articles;
  v_article_id uuid;
  v_pub_id uuid;
  v_dest_pub_id uuid;
  v_cat_id uuid;
  v_role text;
  v_dest_role text;
  v_title text;
  v_slug text;
  v_excerpt text;
  v_content jsonb;
  v_art_status text;
  v_visibility text;
  v_cover_url text;
  v_seo_title text;
  v_seo_description text;
  v_canonical_url text;
  v_scheduled_at timestamptz;
  v_page integer;
  v_page_size integer;
  v_offset integer;
  v_total integer;
  v_search text;
  v_sort text;
  v_from_date timestamptz;
  v_to_date timestamptz;
  v_filter_status text;
  v_filter_pub_id uuid;
  v_plain_text text;
  v_has_image boolean;
  v_cover_path text;
  v_pub_prefix_id uuid;
begin
  begin
    case p_action
      when 'profile.get' then
        select jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'display_name', p.display_name,
          'bio', p.bio,
          'avatar_url', p.avatar_url,
          'website_url', p.website_url,
          'created_at', p.created_at,
          'updated_at', p.updated_at
        ) into v_data
        from public.profiles p
        where p.id = p_user_id;

        if v_data is null then
          v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Profile not found.';
        end if;

      when 'account.permissions' then
        select jsonb_build_object(
          'user_id', p_user_id,
          'granted_scopes', to_jsonb(p_scopes),
          'publications', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'publication_id', pub.id,
                'name', pub.name,
                'slug', pub.slug,
                'role', pm.role,
                'can_publish', pm.role in ('owner', 'admin', 'editor', 'author'),
                'can_manage_settings', pm.role in ('owner', 'admin')
              ) order by pub.name
            )
            from public.publication_members pm
            join public.publications pub on pub.id = pm.publication_id
            where pm.user_id = p_user_id
          ), '[]'::jsonb)
        ) into v_data;

      when 'publications.list' then
        v_page := greatest(1, coalesce((p_payload ->> 'page')::integer, 1));
        v_page_size := least(50, greatest(1, coalesce((p_payload ->> 'page_size')::integer, 20)));
        v_offset := (v_page - 1) * v_page_size;

        select count(*) into v_total
        from public.publication_members pm
        where pm.user_id = p_user_id;

        select coalesce(jsonb_agg(item order by item ->> 'name'), '[]'::jsonb) into v_data
        from (
          select jsonb_build_object(
            'id', pub.id,
            'name', pub.name,
            'slug', pub.slug,
            'description', pub.description,
            'website_url', pub.website_url,
            'logo_url', pub.logo_url,
            'cover_image_url', pub.cover_image_url,
            'owner_id', pub.owner_id,
            'role', pm.role,
            'joined_at', pm.joined_at,
            'created_at', pub.created_at,
            'updated_at', pub.updated_at
          ) as item
          from public.publication_members pm
          join public.publications pub on pub.id = pm.publication_id
          where pm.user_id = p_user_id
          order by pub.name asc
          limit v_page_size offset v_offset
        ) s;

        v_pagination := jsonb_build_object(
          'page', v_page,
          'page_size', v_page_size,
          'total', v_total,
          'total_pages', greatest(1, ceil(v_total::numeric / v_page_size)::integer)
        );

      when 'publications.get' then
        v_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        if v_pub_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication ID.';
        else
          v_role := private.api_user_pub_role(p_user_id, v_pub_id);
          if v_role is null then
            if exists (select 1 from public.publications where id = v_pub_id) then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have access to this publication.';
            else
              v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Publication not found.';
            end if;
          else
            select jsonb_build_object(
              'id', pub.id,
              'name', pub.name,
              'slug', pub.slug,
              'description', pub.description,
              'website_url', pub.website_url,
              'logo_url', pub.logo_url,
              'cover_image_url', pub.cover_image_url,
              'owner_id', pub.owner_id,
              'role', v_role,
              'created_at', pub.created_at,
              'updated_at', pub.updated_at,
              'categories', coalesce((
                select jsonb_agg(
                  jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'description', c.description)
                  order by c.name
                )
                from public.categories c
                where c.publication_id = pub.id
              ), '[]'::jsonb),
              'member_count', (
                select count(*) from public.publication_members pm where pm.publication_id = pub.id
              )
            ) into v_data
            from public.publications pub
            where pub.id = v_pub_id;
          end if;
        end if;

      when 'publications.members' then
        v_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        if v_pub_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication ID.';
        else
          v_role := private.api_user_pub_role(p_user_id, v_pub_id);
          if v_role is null then
            v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You must be a member of this publication.';
          else
            select coalesce(jsonb_agg(
              jsonb_build_object(
                'role', pm.role,
                'joined_at', pm.joined_at,
                'username', prof.username,
                'display_name', prof.display_name,
                'avatar_url', prof.avatar_url
              ) order by pm.joined_at asc
            ), '[]'::jsonb) into v_data
            from public.publication_members pm
            join public.profiles prof on prof.id = pm.user_id
            where pm.publication_id = v_pub_id;
          end if;
        end if;

      when 'tags.list' then
        select coalesce(jsonb_agg(
          jsonb_build_object('id', t.id, 'name', t.name, 'slug', t.slug) order by t.name asc
        ), '[]'::jsonb) into v_data
        from (
          select id, name, slug from public.tags order by name asc limit 100
        ) t;

      when 'media.list' then
        select coalesce(jsonb_agg(
          jsonb_build_object(
            'name', split_part(o.name, '/', 2),
            'path', o.name,
            'size_bytes', (o.metadata ->> 'size')::bigint,
            'mime_type', o.metadata ->> 'mimetype',
            'created_at', o.created_at
          ) order by o.created_at desc
        ), '[]'::jsonb) into v_data
        from (
          select name, metadata, created_at
          from storage.objects
          where bucket_id = 'article-images'
            and name like p_user_id::text || '/%'
          order by created_at desc
          limit 100
        ) o;

      when 'articles.list' then
        v_page := greatest(1, coalesce((p_payload ->> 'page')::integer, 1));
        v_page_size := least(50, greatest(1, coalesce((p_payload ->> 'page_size')::integer, 20)));
        v_offset := (v_page - 1) * v_page_size;
        v_filter_status := nullif(btrim(coalesce(p_payload ->> 'status', '')), '');
        v_filter_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        v_search := nullif(btrim(coalesce(p_payload ->> 'search', '')), '');
        v_sort := coalesce(nullif(btrim(coalesce(p_payload ->> 'sort', '')), ''), 'updated_desc');

        if nullif(btrim(coalesce(p_payload ->> 'publication_id', '')), '') is not null and v_filter_pub_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication_id filter.';
        else
          if nullif(btrim(coalesce(p_payload ->> 'from_date', '')), '') is not null then
            v_from_date := (p_payload ->> 'from_date')::timestamptz;
          end if;
          if nullif(btrim(coalesce(p_payload ->> 'to_date', '')), '') is not null then
            v_to_date := (p_payload ->> 'to_date')::timestamptz;
          end if;

          select count(*) into v_total
          from public.articles a
          where (
            a.author_id = p_user_id
            or (
              a.publication_id is not null
              and private.api_user_pub_role(p_user_id, a.publication_id) in ('owner', 'admin', 'editor')
            )
          )
          and (v_filter_status is null or a.status = v_filter_status)
          and (v_filter_pub_id is null or a.publication_id = v_filter_pub_id)
          and (v_from_date is null or a.created_at >= v_from_date)
          and (v_to_date is null or a.created_at <= v_to_date)
          and (
            v_search is null
            or a.title ilike '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
            or coalesce(a.excerpt, '') ilike '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
            or (a.search_vector is not null and a.search_vector @@ websearch_to_tsquery('english', v_search))
          );

          select coalesce(jsonb_agg(private.api_article_to_json(sub.id)), '[]'::jsonb) into v_data
          from (
            select a.id
            from public.articles a
            where (
              a.author_id = p_user_id
              or (
                a.publication_id is not null
                and private.api_user_pub_role(p_user_id, a.publication_id) in ('owner', 'admin', 'editor')
              )
            )
            and (v_filter_status is null or a.status = v_filter_status)
            and (v_filter_pub_id is null or a.publication_id = v_filter_pub_id)
            and (v_from_date is null or a.created_at >= v_from_date)
            and (v_to_date is null or a.created_at <= v_to_date)
            and (
              v_search is null
              or a.title ilike '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
              or coalesce(a.excerpt, '') ilike '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\'
              or (a.search_vector is not null and a.search_vector @@ websearch_to_tsquery('english', v_search))
            )
            order by
              case when v_sort = 'updated_asc' then a.updated_at end asc,
              case when v_sort = 'published_desc' then a.published_at end desc nulls last,
              case when v_sort = 'created_desc' then a.created_at end desc,
              case when v_sort = 'created_asc' then a.created_at end asc,
              a.updated_at desc
            limit v_page_size offset v_offset
          ) sub;

          v_pagination := jsonb_build_object(
            'page', v_page,
            'page_size', v_page_size,
            'total', v_total,
            'total_pages', greatest(1, ceil(v_total::numeric / v_page_size)::integer)
          );
        end if;

      when 'articles.get', 'seo.get' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then
            v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          elsif not (
            v_article.author_id = p_user_id
            or (
              v_article.publication_id is not null
              and private.api_user_pub_role(p_user_id, v_article.publication_id) in ('owner', 'admin', 'editor')
            )
          ) then
            v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to access this article.';
          else
            if p_action = 'seo.get' then
              v_data := jsonb_build_object(
                'article_id', v_article.id,
                'seo_title', v_article.seo_title,
                'seo_description', v_article.seo_description,
                'canonical_url', v_article.canonical_url,
                'visibility', v_article.visibility,
                'category_id', v_article.category_id,
                'tags', coalesce((
                  select jsonb_agg(t.name order by t.name)
                  from public.article_tags at
                  join public.tags t on t.id = at.tag_id
                  where at.article_id = v_article.id
                ), '[]'::jsonb)
              );
            else
              v_data := private.api_article_to_json(v_article.id);
            end if;
          end if;
        end if;

      when 'articles.create' then
        v_title := btrim(coalesce(p_payload ->> 'title', ''));
        v_slug := private.api_slugify(nullif(btrim(coalesce(p_payload ->> 'slug', '')), ''), 198);
        v_excerpt := nullif(btrim(coalesce(p_payload ->> 'excerpt', '')), '');
        v_content := case
          when p_payload ? 'content' and jsonb_typeof(p_payload -> 'content') = 'object'
            then p_payload -> 'content'
          else '{"type":"doc","content":[]}'::jsonb
        end;
        v_art_status := lower(coalesce(nullif(btrim(coalesce(p_payload ->> 'status', '')), ''), 'draft'));
        v_visibility := lower(coalesce(nullif(btrim(coalesce(p_payload ->> 'visibility', '')), ''), 'public'));
        v_cover_url := nullif(btrim(coalesce(p_payload ->> 'cover_image_url', '')), '');
        v_seo_title := nullif(btrim(coalesce(p_payload ->> 'seo_title', '')), '');
        v_seo_description := nullif(btrim(coalesce(p_payload ->> 'seo_description', '')), '');
        v_canonical_url := nullif(btrim(coalesce(p_payload ->> 'canonical_url', '')), '');
        v_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        v_cat_id := private.safe_uuid(p_payload ->> 'category_id');

        if v_title = '' or char_length(v_title) > 200 then
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Title must be between 1 and 200 characters.';
        elsif v_art_status not in ('draft', 'pending_review') then
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Use publish_article or schedule_article to publish. Creation status must be draft or pending_review.';
        elsif v_visibility not in ('public', 'unlisted') then
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Visibility must be public or unlisted.';
        elsif nullif(btrim(coalesce(p_payload ->> 'publication_id', '')), '') is not null and v_pub_id is null then
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication_id.';
        elsif nullif(btrim(coalesce(p_payload ->> 'category_id', '')), '') is not null and v_cat_id is null then
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid category_id.';
        else
          if v_pub_id is not null then
            v_role := private.api_user_pub_role(p_user_id, v_pub_id);
            if v_role is null then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You are not a member of the target publication.';
            end if;
          end if;

          if v_error_code is null then
            if v_slug is null then
              v_slug := coalesce(private.api_slugify(v_title, 180), 'article');
              if exists (
                select 1 from public.articles a
                where a.slug = v_slug
                  and (
                    (v_pub_id is null and a.publication_id is null and a.author_id = p_user_id)
                    or (v_pub_id is not null and a.publication_id = v_pub_id)
                  )
              ) then
                v_slug := left(v_slug, 180) || '-' || left(encode(extensions.gen_random_bytes(3), 'hex'), 6);
              end if;
            end if;

            insert into public.articles (
              author_id, publication_id, category_id, title, slug, excerpt, content,
              status, visibility, cover_image_url, seo_title, seo_description, canonical_url
            )
            values (
              p_user_id, v_pub_id, v_cat_id, v_title, v_slug, v_excerpt, v_content,
              v_art_status, v_visibility, v_cover_url, v_seo_title, v_seo_description, v_canonical_url
            )
            returning * into v_article;

            if p_payload ? 'tags' then
              perform private.api_sync_article_tags(v_article.id, p_payload -> 'tags');
            end if;

            v_status := 201;
            v_data := private.api_article_to_json(v_article.id);
          end if;
        end if;

      when 'articles.update', 'seo.update', 'media.set_cover' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then
            v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null
              then private.api_user_pub_role(p_user_id, v_article.publication_id)
              else null end;

            if not (v_article.author_id = p_user_id or v_role in ('owner', 'admin', 'editor')) then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to update this article.';
            elsif p_action = 'media.set_cover' then
              v_cover_url := nullif(btrim(coalesce(p_payload ->> 'image_url', '')), '');
              if v_cover_url is null then
                v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'image_url is required.';
              else
                v_cover_path := split_part(split_part(v_cover_url, '/storage/v1/object/public/article-images/', 2), '?', 1);
                if v_cover_path <> '' and position('..' in v_cover_path) = 0 and v_cover_path like p_user_id::text || '/%' then
                  update public.articles set cover_image_url = v_cover_url where id = v_article.id;
                  v_data := private.api_article_to_json(v_article.id);
                else
                  v_cover_path := split_part(split_part(v_cover_url, '/storage/v1/object/public/publication-assets/', 2), '?', 1);
                  v_pub_prefix_id := private.safe_uuid(split_part(v_cover_path, '/', 1));
                  if v_cover_path <> '' and position('..' in v_cover_path) = 0 and v_pub_prefix_id is not null
                    and private.api_user_pub_role(p_user_id, v_pub_prefix_id) in ('owner', 'admin')
                  then
                    update public.articles set cover_image_url = v_cover_url where id = v_article.id;
                    v_data := private.api_article_to_json(v_article.id);
                  else
                    v_status := 403; v_error_code := 'UNTRUSTED_IMAGE_URL';
                    v_error_message := 'image_url must reference an image in your own article-images folder or a publication you own/admin.';
                  end if;
                end if;
              end if;
            else
              v_dest_pub_id := case
                when p_payload ? 'publication_id' then private.safe_uuid(p_payload ->> 'publication_id')
                else v_article.publication_id
              end;

              if p_payload ? 'publication_id'
                and nullif(btrim(coalesce(p_payload ->> 'publication_id', '')), '') is not null
                and v_dest_pub_id is null
              then
                v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication_id.';
              elsif v_dest_pub_id is distinct from v_article.publication_id and v_dest_pub_id is not null then
                v_dest_role := private.api_user_pub_role(p_user_id, v_dest_pub_id);
                if v_dest_role is null then
                  v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You are not a member of the destination publication.';
                end if;
              end if;

              if v_error_code is null and p_payload ? 'status' then
                v_art_status := lower(btrim(coalesce(p_payload ->> 'status', '')));
                if v_art_status not in ('draft', 'pending_review', 'archived') then
                  v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Use publish_article, unpublish_article, or schedule_article to change publishing state.';
                elsif v_dest_pub_id is not null
                  and coalesce(v_dest_role, v_role) = 'contributor'
                  and v_art_status not in ('draft', 'pending_review')
                then
                  v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'Contributors can only set status to draft or pending_review.';
                end if;
              end if;

              if v_error_code is null then
                v_cat_id := case
                  when p_payload ? 'category_id' then private.safe_uuid(p_payload ->> 'category_id')
                  when v_dest_pub_id is distinct from v_article.publication_id and v_dest_pub_id is null then null
                  else v_article.category_id
                end;

                update public.articles set
                  title = case when p_payload ? 'title' then btrim(coalesce(p_payload ->> 'title', '')) else title end,
                  slug = case when p_payload ? 'slug' then coalesce(private.api_slugify(p_payload ->> 'slug', 198), slug) else slug end,
                  excerpt = case when p_payload ? 'excerpt' then nullif(btrim(coalesce(p_payload ->> 'excerpt', '')), '') else excerpt end,
                  content = case when p_payload ? 'content' and jsonb_typeof(p_payload -> 'content') = 'object' then p_payload -> 'content' else content end,
                  publication_id = v_dest_pub_id,
                  category_id = v_cat_id,
                  visibility = case when p_payload ? 'visibility' then lower(btrim(coalesce(p_payload ->> 'visibility', visibility))) else visibility end,
                  status = case when p_payload ? 'status' then lower(btrim(coalesce(p_payload ->> 'status', status))) else status end,
                  cover_image_url = case when p_payload ? 'cover_image_url' then nullif(btrim(coalesce(p_payload ->> 'cover_image_url', '')), '') else cover_image_url end,
                  seo_title = case when p_payload ? 'seo_title' then nullif(btrim(coalesce(p_payload ->> 'seo_title', '')), '') else seo_title end,
                  seo_description = case when p_payload ? 'seo_description' then nullif(btrim(coalesce(p_payload ->> 'seo_description', '')), '') else seo_description end,
                  canonical_url = case when p_payload ? 'canonical_url' then nullif(btrim(coalesce(p_payload ->> 'canonical_url', '')), '') else canonical_url end
                where id = v_article.id;

                if p_payload ? 'tags' then
                  perform private.api_sync_article_tags(v_article.id, p_payload -> 'tags');
                end if;

                v_data := private.api_article_to_json(v_article.id);
              end if;
            end if;
          end if;
        end if;

      when 'articles.delete' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then
            v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null
              then private.api_user_pub_role(p_user_id, v_article.publication_id)
              else null end;

            if (
              (v_article.publication_id is null and v_article.author_id = p_user_id)
              or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor'))
              or (v_article.publication_id is not null and v_article.author_id = p_user_id and (v_role = 'author' or v_article.status = 'draft'))
            ) then
              delete from public.articles where id = v_article.id;
              v_status := 204;
              v_data := jsonb_build_object('deleted', true, 'id', v_article.id);
            else
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to delete this article.';
            end if;
          end if;
        end if;

      when 'articles.publish' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then
            v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null
              then private.api_user_pub_role(p_user_id, v_article.publication_id)
              else null end;

            if not (
              (v_article.publication_id is null and v_article.author_id = p_user_id)
              or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor'))
              or (v_article.publication_id is not null and v_article.author_id = p_user_id and v_role = 'author')
            ) then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to publish this article.';
            else
              v_visibility := lower(coalesce(nullif(btrim(coalesce(p_payload ->> 'visibility', '')), ''), v_article.visibility));
              v_plain_text := btrim(private.extract_tiptap_text(v_article.content));
              v_has_image := position('"type":"image"' in v_article.content::text) > 0;

              if v_visibility not in ('public', 'unlisted') then
                v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Visibility must be public or unlisted.';
              elsif btrim(v_article.title) = '' then
                v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Add an article title before publishing.';
              elsif v_plain_text = '' and not v_has_image then
                v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Write some content or add an image before publishing.';
              else
                update public.articles set
                  status = 'published',
                  visibility = v_visibility,
                  published_at = now(),
                  scheduled_at = null,
                  review_note = null,
                  reviewed_by = case when v_article.status = 'pending_review' then p_user_id else reviewed_by end,
                  reviewed_at = case when v_article.status = 'pending_review' then now() else reviewed_at end
                where id = v_article.id;

                v_data := private.api_article_to_json(v_article.id);
              end if;
            end if;
          end if;
        end if;

      when 'articles.unpublish' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then
            v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null
              then private.api_user_pub_role(p_user_id, v_article.publication_id)
              else null end;

            if not (
              (v_article.publication_id is null and v_article.author_id = p_user_id)
              or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor'))
              or (v_article.publication_id is not null and v_article.author_id = p_user_id and v_role = 'author')
            ) then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to unpublish this article.';
            else
              update public.articles set
                status = 'draft',
                scheduled_at = null
              where id = v_article.id;

              v_data := private.api_article_to_json(v_article.id);
            end if;
          end if;
        end if;

      when 'articles.schedule' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then
            v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null
              then private.api_user_pub_role(p_user_id, v_article.publication_id)
              else null end;

            if not (
              (v_article.publication_id is null and v_article.author_id = p_user_id)
              or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor'))
              or (v_article.publication_id is not null and v_article.author_id = p_user_id and v_role = 'author')
            ) then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to schedule this article.';
            else
              v_visibility := lower(coalesce(nullif(btrim(coalesce(p_payload ->> 'visibility', '')), ''), v_article.visibility));
              if nullif(btrim(coalesce(p_payload ->> 'scheduled_at', '')), '') is null then
                v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'scheduled_at ISO timestamp is required.';
              else
                v_scheduled_at := (p_payload ->> 'scheduled_at')::timestamptz;
                v_plain_text := btrim(private.extract_tiptap_text(v_article.content));
                v_has_image := position('"type":"image"' in v_article.content::text) > 0;

                if v_scheduled_at <= now() + interval '30 seconds' then
                  v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'scheduled_at must be at least 30 seconds in the future.';
                elsif v_visibility not in ('public', 'unlisted') then
                  v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Visibility must be public or unlisted.';
                elsif btrim(v_article.title) = '' then
                  v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Add an article title before scheduling.';
                elsif v_plain_text = '' and not v_has_image then
                  v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Write some content or add an image before scheduling.';
                else
                  update public.articles set
                    status = 'scheduled',
                    visibility = v_visibility,
                    scheduled_at = v_scheduled_at,
                    review_note = null,
                    reviewed_by = case when v_article.status = 'pending_review' then p_user_id else reviewed_by end,
                    reviewed_at = case when v_article.status = 'pending_review' then now() else reviewed_at end
                  where id = v_article.id;

                  v_data := private.api_article_to_json(v_article.id);
                end if;
              end if;
            end if;
          end if;
        end if;

      when 'media.prepare' then
        v_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        if nullif(btrim(coalesce(p_payload ->> 'publication_id', '')), '') is not null and v_pub_id is null then
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication_id.';
        elsif v_pub_id is not null then
          v_role := private.api_user_pub_role(p_user_id, v_pub_id);
          if v_role not in ('owner', 'admin') then
            v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'Owner or admin access is required to upload publication assets.';
          else
            v_data := jsonb_build_object('user_id', p_user_id, 'publication_id', v_pub_id, 'bucket', 'publication-assets');
          end if;
        else
          v_data := jsonb_build_object('user_id', p_user_id, 'bucket', 'article-images');
        end if;

      else
        v_status := 400; v_error_code := 'BAD_REQUEST'; v_error_message := 'Unsupported action.';
    end case;
  exception
    when unique_violation then
      v_status := 409; v_error_code := 'CONFLICT'; v_error_message := 'A resource with that unique identifier or slug already exists.';
    when check_violation then
      v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Request data failed database validation constraints.';
    when foreign_key_violation then
      v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Referenced resource does not exist.';
    when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
      v_status := 400; v_error_code := 'BAD_REQUEST'; v_error_message := 'Invalid parameter format or timestamp.';
    when others then
      v_status := 500; v_error_code := 'INTERNAL_ERROR'; v_error_message := 'An internal error occurred while processing the request.';
  end;

  return jsonb_build_object(
    'ok', v_error_code is null,
    'status', v_status,
    'error_code', v_error_code,
    'error_message', v_error_message,
    'data', v_data,
    'pagination', v_pagination
  );
end;
$$;

revoke execute on function private.execute_user_action(uuid, text[], text, jsonb) from public, anon, authenticated;

-- Update api_v1_execute to delegate to private.execute_user_action (keeps 100% compatibility + zero duplication)
create or replace function public.api_v1_execute(
  p_token text,
  p_action text,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start_ts timestamptz := clock_timestamp();
  v_token_hash text;
  v_token public.api_tokens;
  v_user_id uuid;
  v_required_scope text;
  v_request_id text := coalesce(nullif(btrim(p_payload ->> 'request_id'), ''), gen_random_uuid()::text);
  v_method text := coalesce(nullif(btrim(p_payload ->> 'method'), ''), 'POST');
  v_path text := coalesce(nullif(btrim(p_payload ->> 'path'), ''), '/api/v1');
  v_client_id text := nullif(btrim(coalesce(p_payload ->> 'client_id', '')), '');
  v_idempotency_key text := nullif(btrim(coalesce(p_payload ->> 'idempotency_key', '')), '');
  v_request_hash text := nullif(btrim(coalesce(p_payload ->> 'request_hash', '')), '');
  v_rate jsonb := null;
  v_existing_idem public.api_idempotency_keys;
  v_is_mutating boolean := p_action in (
    'articles.create', 'articles.update', 'articles.delete',
    'articles.publish', 'articles.unpublish', 'articles.schedule',
    'seo.update', 'media.set_cover'
  );
  v_exec jsonb;
  v_status integer;
  v_error_code text;
  v_duration_ms integer;
  v_response jsonb;
begin
  if p_token is null or p_token !~ '^bp_live_[A-Za-z0-9_-]{32,128}$' then
    return jsonb_build_object('ok', false, 'status', 401, 'error_code', 'UNAUTHORIZED', 'error_message', 'Missing or malformed API token.');
  end if;

  v_token_hash := encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  select t.* into v_token from public.api_tokens t where t.token_hash = v_token_hash;

  if v_token.id is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error_code', 'UNAUTHORIZED', 'error_message', 'Invalid API token.');
  end if;

  if v_token.revoked_at is not null then
    perform private.api_log_request(v_request_id, v_token.id, v_token.user_id, v_method, v_path, p_action, 401, 'TOKEN_REVOKED', false, v_client_id, null);
    return jsonb_build_object('ok', false, 'status', 401, 'error_code', 'TOKEN_REVOKED', 'error_message', 'This API token has been revoked.');
  end if;

  if v_token.expires_at is not null and v_token.expires_at <= now() then
    perform private.api_log_request(v_request_id, v_token.id, v_token.user_id, v_method, v_path, p_action, 401, 'TOKEN_EXPIRED', false, v_client_id, null);
    return jsonb_build_object('ok', false, 'status', 401, 'error_code', 'TOKEN_EXPIRED', 'error_message', 'This API token has expired.');
  end if;

  v_user_id := v_token.user_id;
  v_required_scope := private.api_required_scope(p_action);
  if v_required_scope is null then
    return jsonb_build_object('ok', false, 'status', 400, 'error_code', 'BAD_REQUEST', 'error_message', 'Unsupported API action.');
  end if;

  if not (v_required_scope = any (v_token.scopes)) then
    perform private.api_log_request(v_request_id, v_token.id, v_user_id, v_method, v_path, p_action, 403, 'INSUFFICIENT_SCOPE', false, v_client_id, null);
    return jsonb_build_object('ok', false, 'status', 403, 'error_code', 'INSUFFICIENT_SCOPE', 'error_message', format('Token is missing required scope: %s', v_required_scope));
  end if;

  if p_action = 'log.record' then
    perform private.api_log_request(
      v_request_id, v_token.id, v_user_id,
      coalesce(nullif(btrim(p_payload ->> 'log_method'), ''), 'POST'),
      coalesce(nullif(btrim(p_payload ->> 'log_path'), ''), '/api/v1/media/upload'),
      coalesce(nullif(btrim(p_payload ->> 'log_action'), ''), 'media.upload'),
      coalesce((p_payload ->> 'log_status')::integer, 200),
      nullif(btrim(coalesce(p_payload ->> 'log_error_code', '')), ''),
      false, v_client_id,
      case when p_payload ? 'duration_ms' then (p_payload ->> 'duration_ms')::integer else null end
    );
    return jsonb_build_object('ok', true, 'status', 200, 'data', jsonb_build_object('logged', true));
  end if;

  v_rate := private.api_check_rate_limit(v_token.id, v_user_id, 60, 120);
  if not coalesce((v_rate ->> 'allowed')::boolean, false) then
    perform private.api_log_request(v_request_id, v_token.id, v_user_id, v_method, v_path, p_action, 429, 'RATE_LIMITED', true, v_client_id, null);
    return jsonb_build_object('ok', false, 'status', 429, 'error_code', 'RATE_LIMITED', 'error_message', 'Rate limit exceeded. Please retry after the reset window.', 'rate_limit', v_rate);
  end if;

  if v_token.last_used_at is null or v_token.last_used_at < now() - interval '30 seconds' then
    update public.api_tokens set last_used_at = now() where id = v_token.id;
  end if;

  if v_is_mutating and v_idempotency_key is not null then
    if char_length(v_idempotency_key) < 8 or char_length(v_idempotency_key) > 128 then
      return jsonb_build_object('ok', false, 'status', 400, 'error_code', 'VALIDATION_ERROR', 'error_message', 'Idempotency-Key header must be between 8 and 128 characters.', 'rate_limit', v_rate);
    end if;

    select * into v_existing_idem
    from public.api_idempotency_keys k
    where k.user_id = v_user_id and k.method = v_method and k.path = v_path and k.idempotency_key = v_idempotency_key and k.expires_at > now();

    if v_existing_idem.id is not null then
      if v_request_hash is not null and v_existing_idem.request_hash <> v_request_hash then
        perform private.api_log_request(v_request_id, v_token.id, v_user_id, v_method, v_path, p_action, 409, 'IDEMPOTENCY_CONFLICT', false, v_client_id, null);
        return jsonb_build_object('ok', false, 'status', 409, 'error_code', 'IDEMPOTENCY_CONFLICT', 'error_message', 'Idempotency-Key was already used with a different request payload.', 'rate_limit', v_rate);
      end if;
      perform private.api_log_request(v_request_id, v_token.id, v_user_id, v_method, v_path, p_action, v_existing_idem.status_code, null, false, v_client_id, null);
      return v_existing_idem.response_body || jsonb_build_object('replayed', true, 'rate_limit', v_rate);
    end if;
  end if;

  v_exec := private.execute_user_action(v_user_id, v_token.scopes, p_action, p_payload);
  v_status := (v_exec ->> 'status')::integer;
  v_error_code := nullif(v_exec ->> 'error_code', '');
  v_duration_ms := greatest(0, floor(extract(epoch from (clock_timestamp() - v_start_ts)) * 1000)::integer);

  perform private.api_log_request(v_request_id, v_token.id, v_user_id, v_method, v_path, p_action, v_status, v_error_code, false, v_client_id, v_duration_ms);

  if v_error_code is not null then
    v_response := jsonb_build_object('ok', false, 'status', v_status, 'error_code', v_error_code, 'error_message', v_exec ->> 'error_message', 'rate_limit', v_rate);
  else
    v_response := jsonb_build_object('ok', true, 'status', v_status, 'data', v_exec -> 'data', 'rate_limit', v_rate);
    if v_exec -> 'pagination' is not null and jsonb_typeof(v_exec -> 'pagination') <> 'null' then
      v_response := v_response || jsonb_build_object('pagination', v_exec -> 'pagination');
    end if;
  end if;

  if v_is_mutating and v_idempotency_key is not null and v_status < 500 and v_status <> 429 then
    insert into public.api_idempotency_keys (user_id, idempotency_key, method, path, request_hash, status_code, response_body)
    values (v_user_id, v_idempotency_key, v_method, v_path, coalesce(v_request_hash, ''), v_status, v_response - 'rate_limit')
    on conflict (user_id, method, path, idempotency_key) do nothing;
  end if;

  return v_response;
end;
$$;

-- ============================================================================
-- 4. OAuth 2.1 Gateway Functions & MCP Execution RPC
-- ============================================================================

create or replace function public.oauth_register_client(
  p_client_name text,
  p_redirect_uris text[],
  p_auth_method text default 'none',
  p_secret_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client_id text;
  v_uri text;
begin
  if p_client_name is null or char_length(btrim(p_client_name)) < 1 or char_length(btrim(p_client_name)) > 120 then
    return jsonb_build_object('ok', false, 'error', 'invalid_client_metadata', 'error_description', 'client_name must be 1–120 characters.');
  end if;

  if p_redirect_uris is null or cardinality(p_redirect_uris) < 1 or cardinality(p_redirect_uris) > 20 then
    return jsonb_build_object('ok', false, 'error', 'invalid_redirect_uri', 'error_description', 'Provide 1–20 redirect URIs.');
  end if;

  foreach v_uri in array p_redirect_uris
  loop
    if v_uri !~ '^https://[^/\s]+(/.*)?$' and v_uri !~ '^http://(localhost|127\.0\.0\.1)(:[0-9]+)?(/.*)?$' then
      return jsonb_build_object('ok', false, 'error', 'invalid_redirect_uri', 'error_description', 'Redirect URIs must use https:// or loopback http://localhost / http://127.0.0.1.');
    end if;
  end loop;

  if p_auth_method not in ('none', 'client_secret_post') then
    return jsonb_build_object('ok', false, 'error', 'invalid_client_metadata', 'error_description', 'Unsupported token_endpoint_auth_method.');
  end if;

  v_client_id := 'bp_client_' || replace(encode(extensions.gen_random_bytes(16), 'hex'), '+', '');

  insert into public.oauth_clients (client_id, client_secret_hash, client_name, redirect_uris, token_endpoint_auth_method)
  values (v_client_id, p_secret_hash, btrim(p_client_name), p_redirect_uris, p_auth_method);

  return jsonb_build_object(
    'ok', true,
    'client_id', v_client_id,
    'client_name', btrim(p_client_name),
    'redirect_uris', to_jsonb(p_redirect_uris),
    'grant_types', array['authorization_code', 'refresh_token'],
    'token_endpoint_auth_method', p_auth_method
  );
end;
$$;

revoke execute on function public.oauth_register_client(text, text[], text, text) from public;
grant execute on function public.oauth_register_client(text, text[], text, text) to anon, authenticated;

create or replace function public.oauth_get_client(p_client_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'client_id', c.client_id,
    'client_name', c.client_name,
    'redirect_uris', to_jsonb(c.redirect_uris),
    'token_endpoint_auth_method', c.token_endpoint_auth_method
  )
  from public.oauth_clients c
  where c.client_id = p_client_id;
$$;

revoke execute on function public.oauth_get_client(text) from public;
grant execute on function public.oauth_get_client(text) to anon, authenticated;

-- Must be called by an authenticated Supabase Auth user (derives user_id strictly from auth.uid())
create or replace function public.oauth_create_authorization_code(
  p_client_id text,
  p_redirect_uri text,
  p_code_challenge text,
  p_scopes text[],
  p_resource text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_client public.oauth_clients;
  v_raw_code text;
  v_code_hash text;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'access_denied', 'error_description', 'User authentication required.');
  end if;

  select * into v_client from public.oauth_clients where client_id = p_client_id;
  if v_client.id is null then
    return jsonb_build_object('ok', false, 'error', 'invalid_client', 'error_description', 'Unknown client_id.');
  end if;

  if not (p_redirect_uri = any (v_client.redirect_uris)) then
    return jsonb_build_object('ok', false, 'error', 'invalid_request', 'error_description', 'redirect_uri does not match registered URIs.');
  end if;

  if p_code_challenge is null or p_code_challenge !~ '^[A-Za-z0-9_-]{43,128}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request', 'error_description', 'Valid PKCE S256 code_challenge is required.');
  end if;

  if p_scopes is null or cardinality(p_scopes) < 1 or not (
    p_scopes <@ array['articles:read','articles:write','articles:publish','media:write','publications:read','profile:read']::text[]
  ) then
    return jsonb_build_object('ok', false, 'error', 'invalid_scope', 'error_description', 'Invalid or empty scopes requested.');
  end if;

  v_raw_code := 'bp_code_' || replace(replace(rtrim(encode(extensions.gen_random_bytes(24), 'base64'), '='), '+', '-'), '/', '_');
  v_code_hash := encode(extensions.digest(convert_to(v_raw_code, 'UTF8'), 'sha256'), 'hex');

  insert into public.oauth_authorization_codes (
    code_hash, client_id, user_id, redirect_uri, code_challenge, scopes, resource, expires_at
  )
  values (
    v_code_hash, p_client_id, v_user_id, p_redirect_uri, p_code_challenge, p_scopes,
    nullif(btrim(coalesce(p_resource, '')), ''), now() + interval '5 minutes'
  );

  return jsonb_build_object('ok', true, 'code', v_raw_code);
end;
$$;

revoke execute on function public.oauth_create_authorization_code(text, text, text, text[], text) from public, anon;
grant execute on function public.oauth_create_authorization_code(text, text, text, text[], text) to authenticated;

create or replace function public.oauth_exchange_code(
  p_code text,
  p_client_id text,
  p_redirect_uri text,
  p_code_verifier text,
  p_client_secret_hash text default null,
  p_resource text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code_hash text;
  v_code public.oauth_authorization_codes;
  v_client public.oauth_clients;
  v_computed_challenge text;
  v_access_token text;
  v_refresh_token text;
  v_access_hash text;
  v_refresh_hash text;
begin
  if p_code is null or p_code_verifier is null or char_length(p_code_verifier) < 43 or char_length(p_code_verifier) > 128 then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant', 'error_description', 'Missing or malformed authorization code or code_verifier.');
  end if;

  v_code_hash := encode(extensions.digest(convert_to(p_code, 'UTF8'), 'sha256'), 'hex');

  select * into v_code from public.oauth_authorization_codes where code_hash = v_code_hash;
  if v_code.id is null or v_code.consumed_at is not null or v_code.expires_at <= now() then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant', 'error_description', 'Authorization code is invalid, expired, or already used.');
  end if;

  if v_code.client_id <> p_client_id or v_code.redirect_uri <> p_redirect_uri then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant', 'error_description', 'client_id or redirect_uri mismatch.');
  end if;

  if v_code.resource is not null and nullif(btrim(coalesce(p_resource, '')), '') is not null and v_code.resource <> btrim(p_resource) then
    return jsonb_build_object('ok', false, 'error', 'invalid_target', 'error_description', 'Resource indicator mismatch.');
  end if;

  select * into v_client from public.oauth_clients where client_id = v_code.client_id;
  if v_client.token_endpoint_auth_method = 'client_secret_post' then
    if p_client_secret_hash is null or v_client.client_secret_hash is distinct from p_client_secret_hash then
      return jsonb_build_object('ok', false, 'error', 'invalid_client', 'error_description', 'Invalid client_secret.');
    end if;
  end if;

  v_computed_challenge := rtrim(translate(replace(encode(extensions.digest(convert_to(p_code_verifier, 'UTF8'), 'sha256'), 'base64'), E'\n', ''), '+/', '-_'), '=');
  if v_computed_challenge <> v_code.code_challenge then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant', 'error_description', 'PKCE code_verifier verification failed.');
  end if;

  update public.oauth_authorization_codes set consumed_at = now() where id = v_code.id;

  v_access_token := 'bp_mcp_' || replace(replace(rtrim(encode(extensions.gen_random_bytes(32), 'base64'), '='), '+', '-'), '/', '_');
  v_refresh_token := 'bp_mrf_' || replace(replace(rtrim(encode(extensions.gen_random_bytes(32), 'base64'), '='), '+', '-'), '/', '_');
  v_access_hash := encode(extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'), 'hex');
  v_refresh_hash := encode(extensions.digest(convert_to(v_refresh_token, 'UTF8'), 'sha256'), 'hex');

  insert into public.oauth_tokens (
    user_id, client_id, access_token_hash, refresh_token_hash, token_prefix,
    scopes, resource, expires_at, refresh_expires_at
  )
  values (
    v_code.user_id, v_code.client_id, v_access_hash, v_refresh_hash, left(v_access_token, 16),
    v_code.scopes, coalesce(v_code.resource, nullif(btrim(coalesce(p_resource, '')), '')),
    now() + interval '1 hour', now() + interval '30 days'
  );

  return jsonb_build_object(
    'ok', true,
    'access_token', v_access_token,
    'refresh_token', v_refresh_token,
    'token_type', 'Bearer',
    'expires_in', 3600,
    'scope', array_to_string(v_code.scopes, ' ')
  );
end;
$$;

revoke execute on function public.oauth_exchange_code(text, text, text, text, text, text) from public;
grant execute on function public.oauth_exchange_code(text, text, text, text, text, text) to anon, authenticated;

create or replace function public.oauth_refresh_token(
  p_refresh_token text,
  p_client_id text default null,
  p_client_secret_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref_hash text;
  v_tok public.oauth_tokens;
  v_client public.oauth_clients;
  v_access_token text;
  v_new_refresh text;
  v_access_hash text;
  v_new_ref_hash text;
begin
  if p_refresh_token is null or p_refresh_token !~ '^bp_mrf_[A-Za-z0-9_-]{32,128}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant', 'error_description', 'Invalid refresh token.');
  end if;

  v_ref_hash := encode(extensions.digest(convert_to(p_refresh_token, 'UTF8'), 'sha256'), 'hex');
  select * into v_tok from public.oauth_tokens where refresh_token_hash = v_ref_hash;

  if v_tok.id is null or v_tok.revoked_at is not null or (v_tok.refresh_expires_at is not null and v_tok.refresh_expires_at <= now()) then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant', 'error_description', 'Refresh token is invalid, revoked, or expired.');
  end if;

  if p_client_id is not null and v_tok.client_id <> p_client_id then
    return jsonb_build_object('ok', false, 'error', 'invalid_client', 'error_description', 'client_id mismatch.');
  end if;

  select * into v_client from public.oauth_clients where client_id = v_tok.client_id;
  if v_client.token_endpoint_auth_method = 'client_secret_post' then
    if p_client_secret_hash is null or v_client.client_secret_hash is distinct from p_client_secret_hash then
      return jsonb_build_object('ok', false, 'error', 'invalid_client', 'error_description', 'Invalid client_secret.');
    end if;
  end if;

  v_access_token := 'bp_mcp_' || replace(replace(rtrim(encode(extensions.gen_random_bytes(32), 'base64'), '='), '+', '-'), '/', '_');
  v_new_refresh := 'bp_mrf_' || replace(replace(rtrim(encode(extensions.gen_random_bytes(32), 'base64'), '='), '+', '-'), '/', '_');
  v_access_hash := encode(extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'), 'hex');
  v_new_ref_hash := encode(extensions.digest(convert_to(v_new_refresh, 'UTF8'), 'sha256'), 'hex');

  update public.oauth_tokens set
    access_token_hash = v_access_hash,
    refresh_token_hash = v_new_ref_hash,
    token_prefix = left(v_access_token, 16),
    expires_at = now() + interval '1 hour',
    refresh_expires_at = now() + interval '30 days'
  where id = v_tok.id;

  return jsonb_build_object(
    'ok', true,
    'access_token', v_access_token,
    'refresh_token', v_new_refresh,
    'token_type', 'Bearer',
    'expires_in', 3600,
    'scope', array_to_string(v_tok.scopes, ' ')
  );
end;
$$;

revoke execute on function public.oauth_refresh_token(text, text, text) from public;
grant execute on function public.oauth_refresh_token(text, text, text) to anon, authenticated;

create or replace function public.oauth_revoke_token(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
begin
  if p_token is null or btrim(p_token) = '' then
    return false;
  end if;
  v_hash := encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  update public.oauth_tokens
  set revoked_at = now()
  where revoked_at is null
    and (access_token_hash = v_hash or refresh_token_hash = v_hash);
  return found;
end;
$$;

revoke execute on function public.oauth_revoke_token(text) from public;
grant execute on function public.oauth_revoke_token(text) to anon, authenticated;

-- Authenticated MCP OAuth 2.1 Execution RPC
create or replace function public.mcp_oauth_execute(
  p_access_token text,
  p_action text,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start_ts timestamptz := clock_timestamp();
  v_hash text;
  v_tok public.oauth_tokens;
  v_required_scope text;
  v_request_id text := coalesce(nullif(btrim(p_payload ->> 'request_id'), ''), gen_random_uuid()::text);
  v_expected_resource text := nullif(btrim(coalesce(p_payload ->> 'expected_resource', '')), '');
  v_rate jsonb := null;
  v_exec jsonb;
  v_status integer;
  v_error_code text;
  v_duration_ms integer;
  v_response jsonb;
begin
  if p_access_token is null or p_access_token !~ '^bp_mcp_[A-Za-z0-9_-]{32,128}$' then
    return jsonb_build_object('ok', false, 'status', 401, 'error_code', 'UNAUTHORIZED', 'error_message', 'Missing or malformed OAuth access token.');
  end if;

  v_hash := encode(extensions.digest(convert_to(p_access_token, 'UTF8'), 'sha256'), 'hex');
  select * into v_tok from public.oauth_tokens where access_token_hash = v_hash;

  if v_tok.id is null then
    return jsonb_build_object('ok', false, 'status', 401, 'error_code', 'UNAUTHORIZED', 'error_message', 'Invalid OAuth access token.');
  end if;

  if v_tok.revoked_at is not null then
    perform private.api_log_request(v_request_id, null, v_tok.user_id, 'POST', '/mcp', p_action, 401, 'TOKEN_REVOKED', false, 'mcp:' || v_tok.client_id, null);
    return jsonb_build_object('ok', false, 'status', 401, 'error_code', 'TOKEN_REVOKED', 'error_message', 'This OAuth token has been revoked.');
  end if;

  if v_tok.expires_at <= now() then
    perform private.api_log_request(v_request_id, null, v_tok.user_id, 'POST', '/mcp', p_action, 401, 'TOKEN_EXPIRED', false, 'mcp:' || v_tok.client_id, null);
    return jsonb_build_object('ok', false, 'status', 401, 'error_code', 'TOKEN_EXPIRED', 'error_message', 'This OAuth token has expired.');
  end if;

  if v_tok.resource is not null and v_expected_resource is not null and v_tok.resource <> v_expected_resource then
    perform private.api_log_request(v_request_id, null, v_tok.user_id, 'POST', '/mcp', p_action, 401, 'INVALID_AUDIENCE', false, 'mcp:' || v_tok.client_id, null);
    return jsonb_build_object('ok', false, 'status', 401, 'error_code', 'INVALID_AUDIENCE', 'error_message', 'Token audience does not match this MCP resource.');
  end if;

  if p_action = 'oauth.introspect' then
    v_rate := private.api_check_rate_limit(v_tok.id, v_tok.user_id, 60, 120);
    if not coalesce((v_rate ->> 'allowed')::boolean, false) then
      perform private.api_log_request(v_request_id, null, v_tok.user_id, 'POST', '/mcp', p_action, 429, 'RATE_LIMITED', true, 'mcp:' || v_tok.client_id, null);
      return jsonb_build_object('ok', false, 'status', 429, 'error_code', 'RATE_LIMITED', 'error_message', 'Rate limit exceeded.', 'rate_limit', v_rate);
    end if;
    if v_tok.last_used_at is null or v_tok.last_used_at < now() - interval '30 seconds' then
      update public.oauth_tokens set last_used_at = now() where id = v_tok.id;
    end if;
    return jsonb_build_object(
      'ok', true,
      'status', 200,
      'data', jsonb_build_object('user_id', v_tok.user_id, 'client_id', v_tok.client_id, 'scopes', to_jsonb(v_tok.scopes)),
      'rate_limit', v_rate
    );
  end if;

  v_required_scope := private.api_required_scope(p_action);
  if v_required_scope is null then
    return jsonb_build_object('ok', false, 'status', 400, 'error_code', 'BAD_REQUEST', 'error_message', 'Unsupported MCP action.');
  end if;

  if not (v_required_scope = any (v_tok.scopes)) then
    perform private.api_log_request(v_request_id, null, v_tok.user_id, 'POST', '/mcp', p_action, 403, 'INSUFFICIENT_SCOPE', false, 'mcp:' || v_tok.client_id, null);
    return jsonb_build_object('ok', false, 'status', 403, 'error_code', 'INSUFFICIENT_SCOPE', 'error_message', format('Token is missing required scope: %s', v_required_scope));
  end if;

  if p_action = 'log.record' then
    perform private.api_log_request(
      v_request_id, null, v_tok.user_id, 'POST', '/mcp',
      coalesce(nullif(btrim(p_payload ->> 'log_action'), ''), 'media.upload'),
      coalesce((p_payload ->> 'log_status')::integer, 200),
      nullif(btrim(coalesce(p_payload ->> 'log_error_code', '')), ''),
      false, 'mcp:' || v_tok.client_id,
      case when p_payload ? 'duration_ms' then (p_payload ->> 'duration_ms')::integer else null end
    );
    return jsonb_build_object('ok', true, 'status', 200, 'data', jsonb_build_object('logged', true));
  end if;

  v_rate := private.api_check_rate_limit(v_tok.id, v_tok.user_id, 60, 120);
  if not coalesce((v_rate ->> 'allowed')::boolean, false) then
    perform private.api_log_request(v_request_id, null, v_tok.user_id, 'POST', '/mcp', p_action, 429, 'RATE_LIMITED', true, 'mcp:' || v_tok.client_id, null);
    return jsonb_build_object('ok', false, 'status', 429, 'error_code', 'RATE_LIMITED', 'error_message', 'Rate limit exceeded.', 'rate_limit', v_rate);
  end if;

  if v_tok.last_used_at is null or v_tok.last_used_at < now() - interval '30 seconds' then
    update public.oauth_tokens set last_used_at = now() where id = v_tok.id;
  end if;

  v_exec := private.execute_user_action(v_tok.user_id, v_tok.scopes, p_action, p_payload);
  v_status := (v_exec ->> 'status')::integer;
  v_error_code := nullif(v_exec ->> 'error_code', '');
  v_duration_ms := greatest(0, floor(extract(epoch from (clock_timestamp() - v_start_ts)) * 1000)::integer);

  perform private.api_log_request(v_request_id, null, v_tok.user_id, 'POST', '/mcp', p_action, v_status, v_error_code, false, 'mcp:' || v_tok.client_id, v_duration_ms);

  if v_error_code is not null then
    v_response := jsonb_build_object('ok', false, 'status', v_status, 'error_code', v_error_code, 'error_message', v_exec ->> 'error_message', 'rate_limit', v_rate);
  else
    v_response := jsonb_build_object('ok', true, 'status', v_status, 'data', v_exec -> 'data', 'rate_limit', v_rate);
    if v_exec -> 'pagination' is not null and jsonb_typeof(v_exec -> 'pagination') <> 'null' then
      v_response := v_response || jsonb_build_object('pagination', v_exec -> 'pagination');
    end if;
  end if;

  return v_response;
end;
$$;

revoke execute on function public.mcp_oauth_execute(text, text, jsonb) from public;
grant execute on function public.mcp_oauth_execute(text, text, jsonb) to anon, authenticated;
