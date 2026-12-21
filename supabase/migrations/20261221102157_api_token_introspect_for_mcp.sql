-- Migration 12: Allow any valid unrevoked/unexpired bp_live_ token to pass
-- MCP initialize/list preflight via p_action = 'api.introspect' without requiring profile:read.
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

  if p_action = 'api.introspect' then
    v_rate := private.api_check_rate_limit(v_token.id, v_user_id, 60, 120);
    if not coalesce((v_rate ->> 'allowed')::boolean, false) then
      perform private.api_log_request(v_request_id, v_token.id, v_user_id, v_method, v_path, p_action, 429, 'RATE_LIMITED', true, v_client_id, null);
      return jsonb_build_object('ok', false, 'status', 429, 'error_code', 'RATE_LIMITED', 'error_message', 'Rate limit exceeded.', 'rate_limit', v_rate);
    end if;
    if v_token.last_used_at is null or v_token.last_used_at < now() - interval '30 seconds' then
      update public.api_tokens set last_used_at = now() where id = v_token.id;
    end if;
    return jsonb_build_object('ok', true, 'status', 200, 'data', jsonb_build_object('user_id', v_user_id, 'scopes', to_jsonb(v_token.scopes)), 'rate_limit', v_rate);
  end if;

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
