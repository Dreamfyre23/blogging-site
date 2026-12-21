-- Migration 9: Developer Portal & REST API v1
-- Adds api_tokens (column-level grants hiding token_hash), api_request_logs,
-- distributed api_rate_limits, api_idempotency_keys, hourly pg_cron cleanup,
-- private helper functions, and the single authenticated gateway public.api_v1_execute.

-- ============================================================================
-- 1. Tables
-- ============================================================================

create table public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  token_prefix text not null,
  token_hash text not null,
  scopes text[] not null,
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint api_tokens_token_hash_unique unique (token_hash),
  constraint api_tokens_name_length check (char_length(btrim(name)) between 1 and 80),
  constraint api_tokens_prefix_format check (token_prefix ~ '^bp_live_[A-Za-z0-9_-]{4,24}$'),
  constraint api_tokens_hash_format check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint api_tokens_scopes_valid check (
    cardinality(scopes) >= 1
    and scopes <@ array[
      'articles:read',
      'articles:write',
      'articles:publish',
      'media:write',
      'publications:read',
      'profile:read'
    ]::text[]
  )
);

create index idx_api_tokens_user_created
  on public.api_tokens (user_id, created_at desc);

create index idx_api_tokens_active_hash
  on public.api_tokens (token_hash)
  where revoked_at is null;

create table public.api_request_logs (
  id uuid primary key default gen_random_uuid(),
  request_id text not null,
  token_id uuid references public.api_tokens (id) on delete set null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  method text not null,
  path text not null,
  action text not null,
  status_code integer not null,
  error_code text,
  rate_limited boolean not null default false,
  client_id text,
  duration_ms integer,
  created_at timestamptz not null default now(),
  constraint api_request_logs_status_range check (status_code between 100 and 599)
);

create index idx_api_request_logs_user_created
  on public.api_request_logs (user_id, created_at desc);

create index idx_api_request_logs_token_created
  on public.api_request_logs (token_id, created_at desc)
  where token_id is not null;

create table public.api_rate_limits (
  bucket_key text not null,
  window_start timestamptz not null,
  request_count integer not null default 1,
  primary key (bucket_key, window_start)
);

create index idx_api_rate_limits_window_start
  on public.api_rate_limits (window_start);

create table public.api_idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key text not null,
  method text not null,
  path text not null,
  request_hash text not null,
  status_code integer not null,
  response_body jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint api_idempotency_unique unique (user_id, method, path, idempotency_key),
  constraint api_idempotency_key_length check (char_length(idempotency_key) between 8 and 128)
);

create index idx_api_idempotency_expires_at
  on public.api_idempotency_keys (expires_at);

-- ============================================================================
-- 2. RLS & Least-Privilege Grants
-- ============================================================================

alter table public.api_tokens enable row level security;
alter table public.api_request_logs enable row level security;
alter table public.api_rate_limits enable row level security;
alter table public.api_idempotency_keys enable row level security;

revoke all on table
  public.api_tokens,
  public.api_request_logs,
  public.api_rate_limits,
  public.api_idempotency_keys
from public, anon, authenticated;

-- Column-level grants ensure token_hash can NEVER be selected back via Data API
grant select (id, user_id, name, token_prefix, scopes, expires_at, last_used_at, revoked_at, created_at)
  on table public.api_tokens to authenticated;
grant insert (user_id, name, token_prefix, token_hash, scopes, expires_at)
  on table public.api_tokens to authenticated;
grant update (name, revoked_at)
  on table public.api_tokens to authenticated;
grant delete on table public.api_tokens to authenticated;

grant select on table public.api_request_logs to authenticated;

-- api_tokens policies
create policy "api_tokens_select_own"
  on public.api_tokens for select to authenticated
  using (user_id = (select auth.uid()));

create policy "api_tokens_insert_own"
  on public.api_tokens for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and revoked_at is null
    and (expires_at is null or expires_at > now())
  );

create policy "api_tokens_update_own"
  on public.api_tokens for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "api_tokens_delete_own"
  on public.api_tokens for delete to authenticated
  using (user_id = (select auth.uid()));

-- api_request_logs policies (read-only for owning user)
create policy "api_request_logs_select_own"
  on public.api_request_logs for select to authenticated
  using (user_id = (select auth.uid()));

-- Note: api_rate_limits and api_idempotency_keys intentionally have zero client grants/policies.

-- ============================================================================
-- 3. Private Helpers (unexposed `private` schema)
-- ============================================================================

create or replace function private.api_user_pub_role(
  p_user_id uuid,
  p_publication_id uuid
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select pm.role
  from public.publication_members pm
  where pm.publication_id = p_publication_id
    and pm.user_id = p_user_id
  limit 1;
$$;

revoke execute on function private.api_user_pub_role(uuid, uuid) from public, anon, authenticated;

create or replace function private.api_required_scope(p_action text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_action
    when 'profile.get' then 'profile:read'
    when 'publications.list' then 'publications:read'
    when 'publications.get' then 'publications:read'
    when 'articles.list' then 'articles:read'
    when 'articles.get' then 'articles:read'
    when 'articles.create' then 'articles:write'
    when 'articles.update' then 'articles:write'
    when 'articles.delete' then 'articles:write'
    when 'articles.publish' then 'articles:publish'
    when 'articles.unpublish' then 'articles:publish'
    when 'articles.schedule' then 'articles:publish'
    when 'media.prepare' then 'media:write'
    when 'log.record' then 'media:write'
    else null
  end;
$$;

revoke execute on function private.api_required_scope(text) from public, anon, authenticated;

create or replace function private.api_check_rate_limit(
  p_token_id uuid,
  p_user_id uuid,
  p_token_limit integer default 60,
  p_user_limit integer default 120
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := date_trunc('minute', now());
  v_reset bigint := extract(epoch from (date_trunc('minute', now()) + interval '1 minute'))::bigint;
  v_token_count integer;
  v_user_count integer;
  v_allowed boolean;
begin
  insert into public.api_rate_limits (bucket_key, window_start, request_count)
  values ('token:' || p_token_id::text, v_window, 1)
  on conflict (bucket_key, window_start)
  do update set request_count = public.api_rate_limits.request_count + 1
  returning request_count into v_token_count;

  insert into public.api_rate_limits (bucket_key, window_start, request_count)
  values ('user:' || p_user_id::text, v_window, 1)
  on conflict (bucket_key, window_start)
  do update set request_count = public.api_rate_limits.request_count + 1
  returning request_count into v_user_count;

  v_allowed := (v_token_count <= p_token_limit) and (v_user_count <= p_user_limit);

  return jsonb_build_object(
    'allowed', v_allowed,
    'limit', p_token_limit,
    'remaining', greatest(0, p_token_limit - v_token_count),
    'user_limit', p_user_limit,
    'user_remaining', greatest(0, p_user_limit - v_user_count),
    'reset', v_reset
  );
end;
$$;

revoke execute on function private.api_check_rate_limit(uuid, uuid, integer, integer) from public, anon, authenticated;

create or replace function private.api_log_request(
  p_request_id text,
  p_token_id uuid,
  p_user_id uuid,
  p_method text,
  p_path text,
  p_action text,
  p_status_code integer,
  p_error_code text default null,
  p_rate_limited boolean default false,
  p_client_id text default null,
  p_duration_ms integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.api_request_logs (
    request_id, token_id, user_id, method, path, action,
    status_code, error_code, rate_limited, client_id, duration_ms
  )
  values (
    left(coalesce(nullif(btrim(p_request_id), ''), gen_random_uuid()::text), 128),
    p_token_id,
    p_user_id,
    left(coalesce(nullif(btrim(p_method), ''), 'POST'), 16),
    left(coalesce(nullif(btrim(p_path), ''), '/api/v1'), 256),
    left(coalesce(nullif(btrim(p_action), ''), 'unknown'), 64),
    least(599, greatest(100, p_status_code)),
    case when p_error_code is null then null else left(p_error_code, 64) end,
    coalesce(p_rate_limited, false),
    case when p_client_id is null then null else left(btrim(p_client_id), 64) end,
    case when p_duration_ms is null then null else greatest(0, p_duration_ms) end
  );
end;
$$;

revoke execute on function private.api_log_request(text, uuid, uuid, text, text, text, integer, text, boolean, text, integer) from public, anon, authenticated;

create or replace function private.api_slugify(p_value text, p_max_len integer default 180)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_slug text;
begin
  v_slug := lower(coalesce(p_value, ''));
  v_slug := regexp_replace(v_slug, '[^a-z0-9]+', '-', 'g');
  v_slug := regexp_replace(v_slug, '^-+|-+$', '', 'g');
  v_slug := left(v_slug, greatest(1, p_max_len));
  v_slug := regexp_replace(v_slug, '-+$', '', 'g');
  return nullif(v_slug, '');
end;
$$;

revoke execute on function private.api_slugify(text, integer) from public, anon, authenticated;

create or replace function private.api_sync_article_tags(
  p_article_id uuid,
  p_tags jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw text;
  v_name text;
  v_slug text;
  v_tag_id uuid;
  v_count integer := 0;
begin
  if p_tags is null or jsonb_typeof(p_tags) <> 'array' then
    return;
  end if;

  delete from public.article_tags where article_id = p_article_id;

  for v_raw in select jsonb_array_elements_text(p_tags)
  loop
    v_count := v_count + 1;
    exit when v_count > 10;

    v_name := left(btrim(coalesce(v_raw, '')), 50);
    v_slug := private.api_slugify(v_name, 48);
    continue when v_name = '' or v_slug is null;

    insert into public.tags (name, slug)
    values (v_name, v_slug)
    on conflict (slug) do update set name = public.tags.name
    returning id into v_tag_id;

    insert into public.article_tags (article_id, tag_id)
    values (p_article_id, v_tag_id)
    on conflict (article_id, tag_id) do nothing;
  end loop;
end;
$$;

revoke execute on function private.api_sync_article_tags(uuid, jsonb) from public, anon, authenticated;

create or replace function private.api_article_to_json(p_article_id uuid)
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
    'status', a.status,
    'visibility', a.visibility,
    'cover_image_url', a.cover_image_url,
    'seo_title', a.seo_title,
    'seo_description', a.seo_description,
    'canonical_url', a.canonical_url,
    'publication_id', a.publication_id,
    'category_id', a.category_id,
    'author_id', a.author_id,
    'review_note', a.review_note,
    'published_at', a.published_at,
    'scheduled_at', a.scheduled_at,
    'submitted_at', a.submitted_at,
    'reviewed_at', a.reviewed_at,
    'created_at', a.created_at,
    'updated_at', a.updated_at,
    'canonical_path', case
      when pub.slug is not null then '/p/' || pub.slug || '/' || a.slug
      else '/@' || prof.username || '/' || a.slug
    end,
    'author', jsonb_build_object(
      'id', prof.id,
      'username', prof.username,
      'display_name', prof.display_name,
      'avatar_url', prof.avatar_url
    ),
    'publication', case
      when pub.id is not null then jsonb_build_object(
        'id', pub.id,
        'name', pub.name,
        'slug', pub.slug,
        'logo_url', pub.logo_url
      )
      else null
    end,
    'category', case
      when cat.id is not null then jsonb_build_object(
        'id', cat.id,
        'name', cat.name,
        'slug', cat.slug
      )
      else null
    end,
    'tags', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'slug', t.slug) order by t.name)
      from public.article_tags at
      join public.tags t on t.id = at.tag_id
      where at.article_id = a.id
    ), '[]'::jsonb)
  )
  from public.articles a
  join public.profiles prof on prof.id = a.author_id
  left join public.publications pub on pub.id = a.publication_id
  left join public.categories cat on cat.id = a.category_id
  where a.id = p_article_id;
$$;

revoke execute on function private.api_article_to_json(uuid) from public, anon, authenticated;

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
end;
$$;

revoke execute on function private.cleanup_api_ephemera() from public, anon, authenticated;

-- Schedule hourly cleanup via existing pg_cron
do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname = 'cleanup-api-ephemera';
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'cleanup-api-ephemera',
    '17 * * * *',
    $cron$select private.cleanup_api_ephemera();$cron$
  );
end $$;

-- ============================================================================
-- 4. Single Authenticated REST API v1 Gateway RPC
-- ============================================================================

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
    'articles.publish', 'articles.unpublish', 'articles.schedule'
  );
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
  v_duration_ms integer;
  v_response jsonb;
begin
  -- 1. Authenticate bearer token format and hash lookup
  if p_token is null or p_token !~ '^bp_live_[A-Za-z0-9_-]{32,128}$' then
    return jsonb_build_object(
      'ok', false,
      'status', 401,
      'error_code', 'UNAUTHORIZED',
      'error_message', 'Missing or malformed API token.'
    );
  end if;

  v_token_hash := encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');

  select t.* into v_token
  from public.api_tokens t
  where t.token_hash = v_token_hash;

  if v_token.id is null then
    return jsonb_build_object(
      'ok', false,
      'status', 401,
      'error_code', 'UNAUTHORIZED',
      'error_message', 'Invalid API token.'
    );
  end if;

  if v_token.revoked_at is not null then
    perform private.api_log_request(
      v_request_id, v_token.id, v_token.user_id, v_method, v_path, p_action,
      401, 'TOKEN_REVOKED', false, v_client_id, null
    );
    return jsonb_build_object(
      'ok', false,
      'status', 401,
      'error_code', 'TOKEN_REVOKED',
      'error_message', 'This API token has been revoked.'
    );
  end if;

  if v_token.expires_at is not null and v_token.expires_at <= now() then
    perform private.api_log_request(
      v_request_id, v_token.id, v_token.user_id, v_method, v_path, p_action,
      401, 'TOKEN_EXPIRED', false, v_client_id, null
    );
    return jsonb_build_object(
      'ok', false,
      'status', 401,
      'error_code', 'TOKEN_EXPIRED',
      'error_message', 'This API token has expired.'
    );
  end if;

  v_user_id := v_token.user_id;

  -- 2. Validate action and scope
  v_required_scope := private.api_required_scope(p_action);
  if v_required_scope is null then
    return jsonb_build_object(
      'ok', false,
      'status', 400,
      'error_code', 'BAD_REQUEST',
      'error_message', 'Unsupported API action.'
    );
  end if;

  if not (v_required_scope = any (v_token.scopes)) then
    perform private.api_log_request(
      v_request_id, v_token.id, v_user_id, v_method, v_path, p_action,
      403, 'INSUFFICIENT_SCOPE', false, v_client_id, null
    );
    return jsonb_build_object(
      'ok', false,
      'status', 403,
      'error_code', 'INSUFFICIENT_SCOPE',
      'error_message', format('Token is missing required scope: %s', v_required_scope)
    );
  end if;

  -- Optional audit-only action after a server-side media upload completes
  if p_action = 'log.record' then
    perform private.api_log_request(
      v_request_id,
      v_token.id,
      v_user_id,
      coalesce(nullif(btrim(p_payload ->> 'log_method'), ''), 'POST'),
      coalesce(nullif(btrim(p_payload ->> 'log_path'), ''), '/api/v1/media/upload'),
      coalesce(nullif(btrim(p_payload ->> 'log_action'), ''), 'media.upload'),
      coalesce((p_payload ->> 'log_status')::integer, 200),
      nullif(btrim(coalesce(p_payload ->> 'log_error_code', '')), ''),
      false,
      v_client_id,
      case when p_payload ? 'duration_ms' then (p_payload ->> 'duration_ms')::integer else null end
    );
    return jsonb_build_object('ok', true, 'status', 200, 'data', jsonb_build_object('logged', true));
  end if;

  -- 3. Atomic distributed rate limiting (per-token 60/min, per-user 120/min)
  v_rate := private.api_check_rate_limit(v_token.id, v_user_id, 60, 120);
  if not coalesce((v_rate ->> 'allowed')::boolean, false) then
    perform private.api_log_request(
      v_request_id, v_token.id, v_user_id, v_method, v_path, p_action,
      429, 'RATE_LIMITED', true, v_client_id, null
    );
    return jsonb_build_object(
      'ok', false,
      'status', 429,
      'error_code', 'RATE_LIMITED',
      'error_message', 'Rate limit exceeded. Please retry after the reset window.',
      'rate_limit', v_rate
    );
  end if;

  -- 4. Update last_used_at (throttled to reduce write contention)
  if v_token.last_used_at is null or v_token.last_used_at < now() - interval '30 seconds' then
    update public.api_tokens
    set last_used_at = now()
    where id = v_token.id;
  end if;

  -- 5. Idempotency check for mutating requests
  if v_is_mutating and v_idempotency_key is not null then
    if char_length(v_idempotency_key) < 8 or char_length(v_idempotency_key) > 128 then
      return jsonb_build_object(
        'ok', false,
        'status', 400,
        'error_code', 'VALIDATION_ERROR',
        'error_message', 'Idempotency-Key header must be between 8 and 128 characters.',
        'rate_limit', v_rate
      );
    end if;

    select * into v_existing_idem
    from public.api_idempotency_keys k
    where k.user_id = v_user_id
      and k.method = v_method
      and k.path = v_path
      and k.idempotency_key = v_idempotency_key
      and k.expires_at > now();

    if v_existing_idem.id is not null then
      if v_request_hash is not null and v_existing_idem.request_hash <> v_request_hash then
        perform private.api_log_request(
          v_request_id, v_token.id, v_user_id, v_method, v_path, p_action,
          409, 'IDEMPOTENCY_CONFLICT', false, v_client_id, null
        );
        return jsonb_build_object(
          'ok', false,
          'status', 409,
          'error_code', 'IDEMPOTENCY_CONFLICT',
          'error_message', 'Idempotency-Key was already used with a different request payload.',
          'rate_limit', v_rate
        );
      end if;

      perform private.api_log_request(
        v_request_id, v_token.id, v_user_id, v_method, v_path, p_action,
        v_existing_idem.status_code, null, false, v_client_id, null
      );
      return v_existing_idem.response_body || jsonb_build_object('replayed', true, 'rate_limit', v_rate);
    end if;
  end if;

  -- 6. Execute requested action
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
        where p.id = v_user_id;

        if v_data is null then
          v_status := 404;
          v_error_code := 'NOT_FOUND';
          v_error_message := 'Profile not found.';
        end if;

      when 'publications.list' then
        v_page := greatest(1, coalesce((p_payload ->> 'page')::integer, 1));
        v_page_size := least(50, greatest(1, coalesce((p_payload ->> 'page_size')::integer, 20)));
        v_offset := (v_page - 1) * v_page_size;

        select count(*) into v_total
        from public.publication_members pm
        where pm.user_id = v_user_id;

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
          where pm.user_id = v_user_id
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
          v_status := 400;
          v_error_code := 'VALIDATION_ERROR';
          v_error_message := 'Invalid publication ID.';
        else
          v_role := private.api_user_pub_role(v_user_id, v_pub_id);
          if v_role is null then
            if exists (select 1 from public.publications where id = v_pub_id) then
              v_status := 403;
              v_error_code := 'FORBIDDEN';
              v_error_message := 'You do not have access to this publication.';
            else
              v_status := 404;
              v_error_code := 'NOT_FOUND';
              v_error_message := 'Publication not found.';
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

      when 'articles.list' then
        v_page := greatest(1, coalesce((p_payload ->> 'page')::integer, 1));
        v_page_size := least(50, greatest(1, coalesce((p_payload ->> 'page_size')::integer, 20)));
        v_offset := (v_page - 1) * v_page_size;
        v_filter_status := nullif(btrim(coalesce(p_payload ->> 'status', '')), '');
        v_filter_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        v_search := nullif(btrim(coalesce(p_payload ->> 'search', '')), '');
        v_sort := coalesce(nullif(btrim(coalesce(p_payload ->> 'sort', '')), ''), 'updated_desc');

        if nullif(btrim(coalesce(p_payload ->> 'publication_id', '')), '') is not null and v_filter_pub_id is null then
          v_status := 400;
          v_error_code := 'VALIDATION_ERROR';
          v_error_message := 'Invalid publication_id filter.';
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
            a.author_id = v_user_id
            or (
              a.publication_id is not null
              and private.api_user_pub_role(v_user_id, a.publication_id) in ('owner', 'admin', 'editor')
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
              a.author_id = v_user_id
              or (
                a.publication_id is not null
                and private.api_user_pub_role(v_user_id, a.publication_id) in ('owner', 'admin', 'editor')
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

      when 'articles.get' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then
          v_status := 400;
          v_error_code := 'VALIDATION_ERROR';
          v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then
            v_status := 404;
            v_error_code := 'NOT_FOUND';
            v_error_message := 'Article not found.';
          elsif not (
            v_article.author_id = v_user_id
            or (
              v_article.publication_id is not null
              and private.api_user_pub_role(v_user_id, v_article.publication_id) in ('owner', 'admin', 'editor')
            )
          ) then
            v_status := 403;
            v_error_code := 'FORBIDDEN';
            v_error_message := 'You do not have permission to access this article.';
          else
            v_data := private.api_article_to_json(v_article.id);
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
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Use /publish or /schedule to publish articles. Creation status must be draft or pending_review.';
        elsif v_visibility not in ('public', 'unlisted') then
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Visibility must be public or unlisted.';
        elsif nullif(btrim(coalesce(p_payload ->> 'publication_id', '')), '') is not null and v_pub_id is null then
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication_id.';
        elsif nullif(btrim(coalesce(p_payload ->> 'category_id', '')), '') is not null and v_cat_id is null then
          v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid category_id.';
        else
          if v_pub_id is not null then
            v_role := private.api_user_pub_role(v_user_id, v_pub_id);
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
                    (v_pub_id is null and a.publication_id is null and a.author_id = v_user_id)
                    or (v_pub_id is not null and a.publication_id = v_pub_id)
                  )
              ) then
                v_slug := left(v_slug, 180) || '-' || left(encode(extensions.gen_random_bytes(3), 'hex'), 6);
              end if;
            end if;

            -- author_id is always derived from the authenticated token owner
            insert into public.articles (
              author_id, publication_id, category_id, title, slug, excerpt, content,
              status, visibility, cover_image_url, seo_title, seo_description, canonical_url
            )
            values (
              v_user_id, v_pub_id, v_cat_id, v_title, v_slug, v_excerpt, v_content,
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

      when 'articles.update' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then
          v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then
            v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null
              then private.api_user_pub_role(v_user_id, v_article.publication_id)
              else null end;

            if not (v_article.author_id = v_user_id or v_role in ('owner', 'admin', 'editor')) then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to update this article.';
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
                v_dest_role := private.api_user_pub_role(v_user_id, v_dest_pub_id);
                if v_dest_role is null then
                  v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You are not a member of the destination publication.';
                end if;
              end if;

              if v_error_code is null and p_payload ? 'status' then
                v_art_status := lower(btrim(coalesce(p_payload ->> 'status', '')));
                if v_art_status not in ('draft', 'pending_review', 'archived') then
                  v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Use /publish, /unpublish, or /schedule endpoints to change publishing state.';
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
              then private.api_user_pub_role(v_user_id, v_article.publication_id)
              else null end;

            if (
              (v_article.publication_id is null and v_article.author_id = v_user_id)
              or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor'))
              or (v_article.publication_id is not null and v_article.author_id = v_user_id and (v_role = 'author' or v_article.status = 'draft'))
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
              then private.api_user_pub_role(v_user_id, v_article.publication_id)
              else null end;

            if not (
              (v_article.publication_id is null and v_article.author_id = v_user_id)
              or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor'))
              or (v_article.publication_id is not null and v_article.author_id = v_user_id and v_role = 'author')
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
                  reviewed_by = case when v_article.status = 'pending_review' then v_user_id else reviewed_by end,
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
              then private.api_user_pub_role(v_user_id, v_article.publication_id)
              else null end;

            if not (
              (v_article.publication_id is null and v_article.author_id = v_user_id)
              or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor'))
              or (v_article.publication_id is not null and v_article.author_id = v_user_id and v_role = 'author')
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
              then private.api_user_pub_role(v_user_id, v_article.publication_id)
              else null end;

            if not (
              (v_article.publication_id is null and v_article.author_id = v_user_id)
              or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor'))
              or (v_article.publication_id is not null and v_article.author_id = v_user_id and v_role = 'author')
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
                    reviewed_by = case when v_article.status = 'pending_review' then v_user_id else reviewed_by end,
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
          v_role := private.api_user_pub_role(v_user_id, v_pub_id);
          if v_role not in ('owner', 'admin') then
            v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'Owner or admin access is required to upload publication assets.';
          else
            v_data := jsonb_build_object('user_id', v_user_id, 'token_id', v_token.id, 'publication_id', v_pub_id, 'bucket', 'publication-assets');
          end if;
        else
          v_data := jsonb_build_object('user_id', v_user_id, 'token_id', v_token.id, 'bucket', 'article-images');
        end if;
    end case;
  exception
    when unique_violation then
      v_status := 409;
      v_error_code := 'CONFLICT';
      v_error_message := 'A resource with that unique identifier or slug already exists.';
    when check_violation then
      v_status := 422;
      v_error_code := 'VALIDATION_ERROR';
      v_error_message := 'Request data failed database validation constraints.';
    when foreign_key_violation then
      v_status := 422;
      v_error_code := 'VALIDATION_ERROR';
      v_error_message := 'Referenced resource does not exist.';
    when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
      v_status := 400;
      v_error_code := 'BAD_REQUEST';
      v_error_message := 'Invalid parameter format or timestamp.';
    when others then
      v_status := 500;
      v_error_code := 'INTERNAL_ERROR';
      v_error_message := 'An internal error occurred while processing the request.';
  end;

  v_duration_ms := greatest(0, floor(extract(epoch from (clock_timestamp() - v_start_ts)) * 1000)::integer);

  perform private.api_log_request(
    v_request_id, v_token.id, v_user_id, v_method, v_path, p_action,
    v_status, v_error_code, false, v_client_id, v_duration_ms
  );

  if v_error_code is not null then
    v_response := jsonb_build_object(
      'ok', false,
      'status', v_status,
      'error_code', v_error_code,
      'error_message', v_error_message,
      'rate_limit', v_rate
    );
  else
    v_response := jsonb_build_object(
      'ok', true,
      'status', v_status,
      'data', v_data,
      'rate_limit', v_rate
    );
    if v_pagination is not null then
      v_response := v_response || jsonb_build_object('pagination', v_pagination);
    end if;
  end if;

  -- Save idempotency record for mutating calls (excluding 5xx and 429)
  if v_is_mutating and v_idempotency_key is not null and v_status < 500 and v_status <> 429 then
    insert into public.api_idempotency_keys (
      user_id, idempotency_key, method, path, request_hash, status_code, response_body
    )
    values (
      v_user_id, v_idempotency_key, v_method, v_path,
      coalesce(v_request_hash, ''),
      v_status,
      v_response - 'rate_limit'
    )
    on conflict (user_id, method, path, idempotency_key) do nothing;
  end if;

  return v_response;
end;
$$;

revoke execute on function public.api_v1_execute(text, text, jsonb) from public;
grant execute on function public.api_v1_execute(text, text, jsonb) to anon, authenticated;
