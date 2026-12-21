-- Migration 13: Complete Reader Engagement System
-- Bookmarks, Reactions, Threaded Comments & Moderation, Follows,
-- Server-Side Deduplicated Notifications + Preferences, Reading History,
-- Personalized Feed RPC, and Shared REST API / MCP Actions.

-- ============================================================================
-- 1. Helper Functions for RLS & Engagement Checks
-- ============================================================================

create or replace function private.is_article_readable_for_engagement(p_article_id uuid)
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
      and a.published_at is not null
      and a.published_at <= now()
  );
$$;

revoke execute on function private.is_article_readable_for_engagement(uuid) from public;
grant execute on function private.is_article_readable_for_engagement(uuid) to anon, authenticated;

create or replace function private.can_moderate_article_comments(p_article_id uuid)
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

revoke execute on function private.can_moderate_article_comments(uuid) from public, anon;
grant execute on function private.can_moderate_article_comments(uuid) to authenticated;

-- ============================================================================
-- 2. Tables
-- ============================================================================

-- A. Bookmarks (private to user)
create table public.article_bookmarks (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint article_bookmarks_unique unique (user_id, article_id)
);

create index idx_article_bookmarks_user_created on public.article_bookmarks (user_id, created_at desc);
create index idx_article_bookmarks_article on public.article_bookmarks (article_id);

-- B. Article Reactions (one active reaction per user per article)
create table public.article_reactions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reaction_type text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint article_reactions_unique unique (user_id, article_id),
  constraint article_reactions_type_check check (reaction_type in ('like', 'clap'))
);

create index idx_article_reactions_article_type on public.article_reactions (article_id, reaction_type);
create index idx_article_reactions_user_article on public.article_reactions (user_id, article_id);

create trigger trg_article_reactions_updated_at
  before update on public.article_reactions
  for each row execute function private.set_updated_at();

-- C. Comments & Threaded Replies + Moderation
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  content text not null,
  status text not null default 'published',
  edited_at timestamptz,
  moderated_by uuid references public.profiles (id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint comments_status_check check (status in ('pending', 'published', 'hidden', 'deleted')),
  constraint comments_content_length check (
    (status = 'deleted' and char_length(content) <= 4000)
    or (char_length(btrim(content)) between 1 and 4000)
  ),
  constraint comments_no_self_parent check (parent_id is null or parent_id <> id)
);

create index idx_comments_article_status_created on public.comments (article_id, status, created_at asc);
create index idx_comments_parent_created on public.comments (parent_id, created_at asc) where parent_id is not null;
create index idx_comments_author_created on public.comments (author_id, created_at desc);

create trigger trg_comments_updated_at
  before update on public.comments
  for each row execute function private.set_updated_at();

-- Validate comment parent belongs to same article & protect immutable columns
create or replace function private.enforce_comment_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_article_id uuid;
begin
  -- Strip ASCII control chars except tabs/newlines
  new.content := regexp_replace(coalesce(new.content, ''), '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g');

  if tg_op = 'INSERT' then
    if new.parent_id is not null then
      select c.article_id into v_parent_article_id
      from public.comments c
      where c.id = new.parent_id;

      if v_parent_article_id is null or v_parent_article_id <> new.article_id then
        raise exception 'Parent comment must belong to the same article.' using errcode = '23514';
      end if;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.author_id is distinct from old.author_id or new.article_id is distinct from old.article_id or new.parent_id is distinct from old.parent_id then
      raise exception 'Comment author, article, and parent cannot be modified.' using errcode = '42501';
    end if;

    if new.status = 'deleted' and old.status <> 'deleted' then
      new.content := '';
    elsif new.content is distinct from old.content then
      new.edited_at := now();
    end if;

    if new.status is distinct from old.status and new.status in ('published', 'hidden', 'pending') then
      new.moderated_by := coalesce((select auth.uid()), new.moderated_by);
      new.moderated_at := now();
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function private.enforce_comment_rules() from public, anon, authenticated;

create trigger trg_comments_enforce_rules
  before insert or update on public.comments
  for each row execute function private.enforce_comment_rules();

-- D. Comment Reactions
create table public.comment_reactions (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reaction_type text not null default 'like',
  created_at timestamptz not null default now(),
  constraint comment_reactions_unique unique (user_id, comment_id),
  constraint comment_reactions_type_check check (reaction_type in ('like', 'clap'))
);

create index idx_comment_reactions_comment on public.comment_reactions (comment_id, reaction_type);

-- E. Author & Publication Follows
create table public.user_follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint user_follows_unique unique (follower_id, following_id),
  constraint user_follows_no_self check (follower_id <> following_id)
);

create index idx_user_follows_follower on public.user_follows (follower_id, created_at desc);
create index idx_user_follows_following on public.user_follows (following_id, created_at desc);

create table public.publication_follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles (id) on delete cascade,
  publication_id uuid not null references public.publications (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint publication_follows_unique unique (follower_id, publication_id)
);

create index idx_publication_follows_follower on public.publication_follows (follower_id, created_at desc);
create index idx_publication_follows_pub on public.publication_follows (publication_id, created_at desc);

-- F. Notification Preferences & Notifications
create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  follow_author boolean not null default true,
  article_reaction boolean not null default true,
  article_comment boolean not null default true,
  comment_reply boolean not null default true,
  comment_reaction boolean not null default true,
  followed_publish boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger trg_notification_preferences_updated_at
  before update on public.notification_preferences
  for each row execute function private.set_updated_at();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  type text not null,
  article_id uuid references public.articles (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  publication_id uuid references public.publications (id) on delete cascade,
  dedupe_key text,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_type_check check (
    type in ('follow_author', 'article_reaction', 'article_comment', 'comment_reply', 'comment_reaction', 'followed_publish')
  )
);

create unique index idx_notifications_dedupe
  on public.notifications (recipient_id, dedupe_key)
  where dedupe_key is not null;

create index idx_notifications_recipient_created
  on public.notifications (recipient_id, created_at desc);

create index idx_notifications_recipient_unread
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;

-- G. Reading History (private, 1 row per user/article updated with last_read_at)
create table public.article_reading_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  article_id uuid not null references public.articles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  read_count integer not null default 1,
  constraint article_reading_history_unique unique (user_id, article_id)
);

create index idx_article_reading_history_user_last on public.article_reading_history (user_id, last_read_at desc);

-- ============================================================================
-- 3. RLS Policies & Least-Privilege Grants
-- ============================================================================

alter table public.article_bookmarks enable row level security;
alter table public.article_reactions enable row level security;
alter table public.comments enable row level security;
alter table public.comment_reactions enable row level security;
alter table public.user_follows enable row level security;
alter table public.publication_follows enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notifications enable row level security;
alter table public.article_reading_history enable row level security;

revoke all on table
  public.article_bookmarks,
  public.article_reactions,
  public.comments,
  public.comment_reactions,
  public.user_follows,
  public.publication_follows,
  public.notification_preferences,
  public.notifications,
  public.article_reading_history
from public, anon, authenticated;

-- Bookmarks (private)
grant select, insert, delete on table public.article_bookmarks to authenticated;
create policy "bookmarks_select_own" on public.article_bookmarks for select to authenticated using (user_id = (select auth.uid()));
create policy "bookmarks_insert_own" on public.article_bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_article_readable_for_engagement(article_id)));
create policy "bookmarks_delete_own" on public.article_bookmarks for delete to authenticated using (user_id = (select auth.uid()));

-- Article reactions
grant select on table public.article_reactions to anon;
grant select, insert, update, delete on table public.article_reactions to authenticated;
create policy "article_reactions_select_public" on public.article_reactions for select to anon, authenticated
  using ((select private.is_article_readable_for_engagement(article_id)));
create policy "article_reactions_insert_own" on public.article_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_article_readable_for_engagement(article_id)));
create policy "article_reactions_update_own" on public.article_reactions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select private.is_article_readable_for_engagement(article_id)));
create policy "article_reactions_delete_own" on public.article_reactions for delete to authenticated using (user_id = (select auth.uid()));

-- Comments
grant select on table public.comments to anon;
grant select, insert, update, delete on table public.comments to authenticated;
create policy "comments_select_anon" on public.comments for select to anon
  using (status in ('published', 'deleted') and (select private.is_article_readable_for_engagement(article_id)));
create policy "comments_select_authenticated" on public.comments for select to authenticated
  using (
    (status in ('published', 'deleted') and (select private.is_article_readable_for_engagement(article_id)))
    or author_id = (select auth.uid())
    or (select private.can_moderate_article_comments(article_id))
  );
create policy "comments_insert_own" on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and status in ('published', 'pending')
    and (select private.is_article_readable_for_engagement(article_id))
  );
create policy "comments_update_author_or_mod" on public.comments for update to authenticated
  using (author_id = (select auth.uid()) or (select private.can_moderate_article_comments(article_id)))
  with check (
    (select private.can_moderate_article_comments(article_id))
    or (
      author_id = (select auth.uid())
      and status in ('published', 'deleted')
    )
  );
create policy "comments_delete_author_or_mod" on public.comments for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.can_moderate_article_comments(article_id)));

-- Comment reactions
grant select on table public.comment_reactions to anon;
grant select, insert, update, delete on table public.comment_reactions to authenticated;
create policy "comment_reactions_select" on public.comment_reactions for select to anon, authenticated
  using (
    exists (
      select 1 from public.comments c
      where c.id = comment_reactions.comment_id
        and c.status = 'published'
        and (select private.is_article_readable_for_engagement(c.article_id))
    )
  );
create policy "comment_reactions_insert_own" on public.comment_reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.comments c
      where c.id = comment_reactions.comment_id
        and c.status = 'published'
        and (select private.is_article_readable_for_engagement(c.article_id))
    )
  );
create policy "comment_reactions_delete_own" on public.comment_reactions for delete to authenticated using (user_id = (select auth.uid()));

-- Follows
grant select on table public.user_follows to anon;
grant select, insert, delete on table public.user_follows to authenticated;
create policy "user_follows_select" on public.user_follows for select to anon, authenticated using (true);
create policy "user_follows_insert_own" on public.user_follows for insert to authenticated with check (follower_id = (select auth.uid()));
create policy "user_follows_delete_own" on public.user_follows for delete to authenticated using (follower_id = (select auth.uid()));

grant select on table public.publication_follows to anon;
grant select, insert, delete on table public.publication_follows to authenticated;
create policy "publication_follows_select" on public.publication_follows for select to anon, authenticated using (true);
create policy "publication_follows_insert_own" on public.publication_follows for insert to authenticated with check (follower_id = (select auth.uid()));
create policy "publication_follows_delete_own" on public.publication_follows for delete to authenticated using (follower_id = (select auth.uid()));

-- Notification preferences (private)
grant select, insert, update on table public.notification_preferences to authenticated;
create policy "notif_prefs_select_own" on public.notification_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy "notif_prefs_insert_own" on public.notification_preferences for insert to authenticated with check (user_id = (select auth.uid()));
create policy "notif_prefs_update_own" on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Notifications (private; no direct client insert)
grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;
grant delete on table public.notifications to authenticated;
create policy "notifications_select_own" on public.notifications for select to authenticated using (recipient_id = (select auth.uid()));
create policy "notifications_update_own" on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));
create policy "notifications_delete_own" on public.notifications for delete to authenticated using (recipient_id = (select auth.uid()));

-- Reading history (private)
grant select, insert, update, delete on table public.article_reading_history to authenticated;
create policy "reading_history_select_own" on public.article_reading_history for select to authenticated using (user_id = (select auth.uid()));
create policy "reading_history_insert_own" on public.article_reading_history for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_article_readable_for_engagement(article_id)));
create policy "reading_history_update_own" on public.article_reading_history for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "reading_history_delete_own" on public.article_reading_history for delete to authenticated using (user_id = (select auth.uid()));

-- ============================================================================
-- 4. Server-Side Notification Helper & Triggers
-- ============================================================================

create or replace function private.create_notification(
  p_recipient_id uuid,
  p_actor_id uuid,
  p_type text,
  p_article_id uuid default null,
  p_comment_id uuid default null,
  p_publication_id uuid default null,
  p_dedupe_key text default null,
  p_payload jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed boolean := true;
begin
  if p_recipient_id is null or (p_actor_id is not null and p_recipient_id = p_actor_id) then
    return;
  end if;

  select case p_type
    when 'follow_author' then coalesce(np.follow_author, true)
    when 'article_reaction' then coalesce(np.article_reaction, true)
    when 'article_comment' then coalesce(np.article_comment, true)
    when 'comment_reply' then coalesce(np.comment_reply, true)
    when 'comment_reaction' then coalesce(np.comment_reaction, true)
    when 'followed_publish' then coalesce(np.followed_publish, true)
    else true
  end into v_allowed
  from (select 1) d
  left join public.notification_preferences np on np.user_id = p_recipient_id;

  if not coalesce(v_allowed, true) then
    return;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, type, article_id, comment_id, publication_id, dedupe_key, payload
  )
  values (
    p_recipient_id, p_actor_id, p_type, p_article_id, p_comment_id, p_publication_id, p_dedupe_key, coalesce(p_payload, '{}'::jsonb)
  )
  on conflict (recipient_id, dedupe_key) where dedupe_key is not null do nothing;
end;
$$;

revoke execute on function private.create_notification(uuid, uuid, text, uuid, uuid, uuid, text, jsonb) from public, anon, authenticated;

create or replace function private.notify_on_user_follow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor record;
begin
  select username, display_name into v_actor from public.profiles where id = new.follower_id;
  perform private.create_notification(
    new.following_id,
    new.follower_id,
    'follow_author',
    null, null, null,
    'follow:' || new.follower_id::text,
    jsonb_build_object('actor_username', v_actor.username, 'actor_name', v_actor.display_name)
  );
  return new;
end;
$$;

revoke execute on function private.notify_on_user_follow() from public, anon, authenticated;
create trigger trg_notify_follow_author after insert on public.user_follows for each row execute function private.notify_on_user_follow();

create or replace function private.notify_on_article_reaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_art record;
  v_actor record;
  v_pub_slug text;
begin
  select a.author_id, a.title, a.slug, a.publication_id, p.username as author_username
  into v_art
  from public.articles a
  join public.profiles p on p.id = a.author_id
  where a.id = new.article_id;

  select username, display_name into v_actor from public.profiles where id = new.user_id;
  if v_art.publication_id is not null then
    select slug into v_pub_slug from public.publications where id = v_art.publication_id;
  end if;

  perform private.create_notification(
    v_art.author_id,
    new.user_id,
    'article_reaction',
    new.article_id, null, v_art.publication_id,
    'ar:' || new.article_id::text || ':' || new.user_id::text,
    jsonb_build_object(
      'actor_username', v_actor.username,
      'actor_name', v_actor.display_name,
      'article_title', v_art.title,
      'reaction_type', new.reaction_type,
      'target_path', case when v_pub_slug is not null then '/p/' || v_pub_slug || '/' || v_art.slug else '/@' || v_art.author_username || '/' || v_art.slug end
    )
  );
  return new;
end;
$$;

revoke execute on function private.notify_on_article_reaction() from public, anon, authenticated;
create trigger trg_notify_article_reaction after insert on public.article_reactions for each row execute function private.notify_on_article_reaction();

create or replace function private.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_art record;
  v_actor record;
  v_parent_author uuid;
  v_pub_slug text;
  v_target_path text;
begin
  if new.status <> 'published' then
    return new;
  end if;

  select a.author_id, a.title, a.slug, a.publication_id, p.username as author_username
  into v_art
  from public.articles a
  join public.profiles p on p.id = a.author_id
  where a.id = new.article_id;

  select username, display_name into v_actor from public.profiles where id = new.author_id;
  if v_art.publication_id is not null then
    select slug into v_pub_slug from public.publications where id = v_art.publication_id;
  end if;

  v_target_path := case
    when v_pub_slug is not null then '/p/' || v_pub_slug || '/' || v_art.slug || '#comments'
    else '/@' || v_art.author_username || '/' || v_art.slug || '#comments'
  end;

  if new.parent_id is not null then
    select author_id into v_parent_author from public.comments where id = new.parent_id;
    perform private.create_notification(
      v_parent_author,
      new.author_id,
      'comment_reply',
      new.article_id, new.id, v_art.publication_id,
      'cr:' || new.id::text || ':' || v_parent_author::text,
      jsonb_build_object(
        'actor_username', v_actor.username,
        'actor_name', v_actor.display_name,
        'article_title', v_art.title,
        'excerpt', left(new.content, 120),
        'target_path', v_target_path
      )
    );
  end if;

  if v_parent_author is distinct from v_art.author_id then
    perform private.create_notification(
      v_art.author_id,
      new.author_id,
      'article_comment',
      new.article_id, new.id, v_art.publication_id,
      'ac:' || new.id::text,
      jsonb_build_object(
        'actor_username', v_actor.username,
        'actor_name', v_actor.display_name,
        'article_title', v_art.title,
        'excerpt', left(new.content, 120),
        'target_path', v_target_path
      )
    );
  end if;

  return new;
end;
$$;

revoke execute on function private.notify_on_comment() from public, anon, authenticated;
create trigger trg_notify_comment_created after insert on public.comments for each row execute function private.notify_on_comment();

create or replace function private.notify_on_comment_reaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_comment record;
  v_art record;
  v_actor record;
  v_pub_slug text;
begin
  select c.author_id, c.article_id, c.content into v_comment from public.comments c where c.id = new.comment_id;
  select a.title, a.slug, a.publication_id, p.username as author_username
  into v_art
  from public.articles a
  join public.profiles p on p.id = a.author_id
  where a.id = v_comment.article_id;

  select username, display_name into v_actor from public.profiles where id = new.user_id;
  if v_art.publication_id is not null then
    select slug into v_pub_slug from public.publications where id = v_art.publication_id;
  end if;

  perform private.create_notification(
    v_comment.author_id,
    new.user_id,
    'comment_reaction',
    v_comment.article_id, new.comment_id, v_art.publication_id,
    'cmtr:' || new.comment_id::text || ':' || new.user_id::text,
    jsonb_build_object(
      'actor_username', v_actor.username,
      'actor_name', v_actor.display_name,
      'article_title', v_art.title,
      'excerpt', left(v_comment.content, 80),
      'target_path', case when v_pub_slug is not null then '/p/' || v_pub_slug || '/' || v_art.slug || '#comments' else '/@' || v_art.author_username || '/' || v_art.slug || '#comments' end
    )
  );
  return new;
end;
$$;

revoke execute on function private.notify_on_comment_reaction() from public, anon, authenticated;
create trigger trg_notify_comment_reaction after insert on public.comment_reactions for each row execute function private.notify_on_comment_reaction();

create or replace function private.notify_on_followed_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rec uuid;
  v_author record;
  v_pub_slug text;
  v_pub_name text;
  v_target_path text;
begin
  if new.status <> 'published' or new.visibility <> 'public' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status = 'published' and old.visibility = 'public' then
    return new;
  end if;

  select username, display_name into v_author from public.profiles where id = new.author_id;
  if new.publication_id is not null then
    select slug, name into v_pub_slug, v_pub_name from public.publications where id = new.publication_id;
  end if;

  v_target_path := case
    when v_pub_slug is not null then '/p/' || v_pub_slug || '/' || new.slug
    else '/@' || v_author.username || '/' || new.slug
  end;

  for v_rec in
    select follower_id from public.user_follows where following_id = new.author_id
    union
    select follower_id from public.publication_follows where publication_id = new.publication_id and new.publication_id is not null
  loop
    perform private.create_notification(
      v_rec,
      new.author_id,
      'followed_publish',
      new.id, null, new.publication_id,
      'pub:' || new.id::text,
      jsonb_build_object(
        'actor_username', v_author.username,
        'actor_name', v_author.display_name,
        'publication_name', v_pub_name,
        'article_title', new.title,
        'target_path', v_target_path
      )
    );
  end loop;

  return new;
end;
$$;

revoke execute on function private.notify_on_followed_publish() from public, anon, authenticated;
create trigger trg_notify_followed_publish
  after insert or update of status, visibility on public.articles
  for each row execute function private.notify_on_followed_publish();

-- ============================================================================
-- 5. Helper RPCs for Session Callers (invoker-safe, derived from auth.uid())
-- ============================================================================

-- Atomic deduplicated reading history upsert
create or replace function public.record_article_read(p_article_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null or p_article_id is null then
    return;
  end if;

  insert into public.article_reading_history (user_id, article_id, last_read_at, read_count)
  values (v_user_id, p_article_id, now(), 1)
  on conflict (user_id, article_id)
  do update set
    last_read_at = now(),
    read_count = case
      when public.article_reading_history.last_read_at < now() - interval '5 minutes'
        then public.article_reading_history.read_count + 1
      else public.article_reading_history.read_count
    end;
end;
$$;

revoke execute on function public.record_article_read(uuid) from public, anon;
grant execute on function public.record_article_read(uuid) to authenticated;

-- Mark all unread notifications read for current session user
create or replace function public.mark_all_notifications_read()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.notifications
  set read_at = now()
  where recipient_id = (select auth.uid())
    and read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

-- Aggregate engagement counts + caller state for an article
create or replace function public.get_article_engagement_summary(p_article_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'like_count', (select count(*) from public.article_reactions ar where ar.article_id = p_article_id and ar.reaction_type = 'like'),
    'clap_count', (select count(*) from public.article_reactions ar where ar.article_id = p_article_id and ar.reaction_type = 'clap'),
    'bookmark_count', (select count(*) from public.article_bookmarks ab where ab.article_id = p_article_id),
    'comment_count', (select count(*) from public.comments c where c.article_id = p_article_id and c.status = 'published'),
    'viewer_reaction', (select ar.reaction_type from public.article_reactions ar where ar.article_id = p_article_id and ar.user_id = (select auth.uid())),
    'viewer_bookmarked', exists (select 1 from public.article_bookmarks ab where ab.article_id = p_article_id and ab.user_id = (select auth.uid()))
  );
$$;

revoke execute on function public.get_article_engagement_summary(uuid) from public;
grant execute on function public.get_article_engagement_summary(uuid) to anon, authenticated;

-- ============================================================================
-- 6. Extend Scope Mapping + Shared Execution Engine (REST API v1 & MCP)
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
    when 'notifications.list' then 'profile:read'
    when 'publications.list' then 'publications:read'
    when 'publications.get' then 'publications:read'
    when 'publications.members' then 'publications:read'
    when 'articles.list' then 'articles:read'
    when 'articles.get' then 'articles:read'
    when 'tags.list' then 'articles:read'
    when 'seo.get' then 'articles:read'
    when 'media.list' then 'articles:read'
    when 'bookmarks.list' then 'articles:read'
    when 'comments.list' then 'articles:read'
    when 'feed.list' then 'articles:read'
    when 'history.list' then 'articles:read'
    when 'articles.create' then 'articles:write'
    when 'articles.update' then 'articles:write'
    when 'articles.delete' then 'articles:write'
    when 'seo.update' then 'articles:write'
    when 'media.set_cover' then 'articles:write'
    when 'bookmarks.add' then 'articles:write'
    when 'bookmarks.remove' then 'articles:write'
    when 'reactions.set' then 'articles:write'
    when 'reactions.remove' then 'articles:write'
    when 'comments.create' then 'articles:write'
    when 'comments.update' then 'articles:write'
    when 'comments.delete' then 'articles:write'
    when 'comments.moderate' then 'articles:write'
    when 'comments.react' then 'articles:write'
    when 'follows.follow_author' then 'articles:write'
    when 'follows.unfollow_author' then 'articles:write'
    when 'follows.follow_publication' then 'articles:write'
    when 'follows.unfollow_publication' then 'articles:write'
    when 'notifications.mark_read' then 'articles:write'
    when 'notifications.mark_all_read' then 'articles:write'
    when 'history.remove' then 'articles:write'
    when 'history.clear' then 'articles:write'
    when 'articles.publish' then 'articles:publish'
    when 'articles.unpublish' then 'articles:publish'
    when 'articles.schedule' then 'articles:publish'
    when 'media.prepare' then 'media:write'
    when 'log.record' then 'media:write'
    else null
  end;
$$;

revoke execute on function private.api_required_scope(text) from public, anon, authenticated;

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
  v_comment public.comments;
  v_comment_id uuid;
  v_parent_id uuid;
  v_target_user_id uuid;
  v_notif_id uuid;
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
  v_reaction_type text;
  v_comment_body text;
  v_mod_status text;
  v_unread_only boolean;
begin
  begin
    case p_action
      when 'profile.get' then
        select jsonb_build_object(
          'id', p.id, 'username', p.username, 'display_name', p.display_name,
          'bio', p.bio, 'avatar_url', p.avatar_url, 'website_url', p.website_url,
          'created_at', p.created_at, 'updated_at', p.updated_at
        ) into v_data from public.profiles p where p.id = p_user_id;
        if v_data is null then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Profile not found.'; end if;

      when 'account.permissions' then
        select jsonb_build_object(
          'user_id', p_user_id,
          'granted_scopes', to_jsonb(p_scopes),
          'publications', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'publication_id', pub.id, 'name', pub.name, 'slug', pub.slug,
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
        select count(*) into v_total from public.publication_members pm where pm.user_id = p_user_id;
        select coalesce(jsonb_agg(item order by item ->> 'name'), '[]'::jsonb) into v_data
        from (
          select jsonb_build_object(
            'id', pub.id, 'name', pub.name, 'slug', pub.slug, 'description', pub.description,
            'website_url', pub.website_url, 'logo_url', pub.logo_url, 'cover_image_url', pub.cover_image_url,
            'owner_id', pub.owner_id, 'role', pm.role, 'joined_at', pm.joined_at,
            'created_at', pub.created_at, 'updated_at', pub.updated_at
          ) as item
          from public.publication_members pm
          join public.publications pub on pub.id = pm.publication_id
          where pm.user_id = p_user_id
          order by pub.name asc limit v_page_size offset v_offset
        ) s;
        v_pagination := jsonb_build_object('page', v_page, 'page_size', v_page_size, 'total', v_total, 'total_pages', greatest(1, ceil(v_total::numeric / v_page_size)::integer));

      when 'publications.get' then
        v_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        if v_pub_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication ID.';
        else
          v_role := private.api_user_pub_role(p_user_id, v_pub_id);
          if v_role is null then
            if exists (select 1 from public.publications where id = v_pub_id) then v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have access to this publication.';
            else v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Publication not found.'; end if;
          else
            select jsonb_build_object(
              'id', pub.id, 'name', pub.name, 'slug', pub.slug, 'description', pub.description,
              'website_url', pub.website_url, 'logo_url', pub.logo_url, 'cover_image_url', pub.cover_image_url,
              'owner_id', pub.owner_id, 'role', v_role, 'created_at', pub.created_at, 'updated_at', pub.updated_at,
              'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug, 'description', c.description) order by c.name) from public.categories c where c.publication_id = pub.id), '[]'::jsonb),
              'member_count', (select count(*) from public.publication_members pm where pm.publication_id = pub.id)
            ) into v_data from public.publications pub where pub.id = v_pub_id;
          end if;
        end if;

      when 'publications.members' then
        v_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        if v_pub_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication ID.';
        else
          v_role := private.api_user_pub_role(p_user_id, v_pub_id);
          if v_role is null then v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You must be a member of this publication.';
          else
            select coalesce(jsonb_agg(jsonb_build_object('role', pm.role, 'joined_at', pm.joined_at, 'username', prof.username, 'display_name', prof.display_name, 'avatar_url', prof.avatar_url) order by pm.joined_at asc), '[]'::jsonb)
            into v_data from public.publication_members pm join public.profiles prof on prof.id = pm.user_id where pm.publication_id = v_pub_id;
          end if;
        end if;

      when 'tags.list' then
        select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'slug', t.slug) order by t.name asc), '[]'::jsonb) into v_data
        from (select id, name, slug from public.tags order by name asc limit 100) t;

      when 'media.list' then
        select coalesce(jsonb_agg(jsonb_build_object('name', split_part(o.name, '/', 2), 'path', o.name, 'size_bytes', (o.metadata ->> 'size')::bigint, 'mime_type', o.metadata ->> 'mimetype', 'created_at', o.created_at) order by o.created_at desc), '[]'::jsonb)
        into v_data from (select name, metadata, created_at from storage.objects where bucket_id = 'article-images' and name like p_user_id::text || '/%' order by created_at desc limit 100) o;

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
          if nullif(btrim(coalesce(p_payload ->> 'from_date', '')), '') is not null then v_from_date := (p_payload ->> 'from_date')::timestamptz; end if;
          if nullif(btrim(coalesce(p_payload ->> 'to_date', '')), '') is not null then v_to_date := (p_payload ->> 'to_date')::timestamptz; end if;

          select count(*) into v_total from public.articles a
          where (a.author_id = p_user_id or (a.publication_id is not null and private.api_user_pub_role(p_user_id, a.publication_id) in ('owner', 'admin', 'editor')))
            and (v_filter_status is null or a.status = v_filter_status)
            and (v_filter_pub_id is null or a.publication_id = v_filter_pub_id)
            and (v_from_date is null or a.created_at >= v_from_date)
            and (v_to_date is null or a.created_at <= v_to_date)
            and (v_search is null or a.title ilike '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\' or coalesce(a.excerpt, '') ilike '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\' or (a.search_vector is not null and a.search_vector @@ websearch_to_tsquery('english', v_search)));

          select coalesce(jsonb_agg(private.api_article_to_json(sub.id)), '[]'::jsonb) into v_data from (
            select a.id from public.articles a
            where (a.author_id = p_user_id or (a.publication_id is not null and private.api_user_pub_role(p_user_id, a.publication_id) in ('owner', 'admin', 'editor')))
              and (v_filter_status is null or a.status = v_filter_status)
              and (v_filter_pub_id is null or a.publication_id = v_filter_pub_id)
              and (v_from_date is null or a.created_at >= v_from_date)
              and (v_to_date is null or a.created_at <= v_to_date)
              and (v_search is null or a.title ilike '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\' or coalesce(a.excerpt, '') ilike '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%' escape '\' or (a.search_vector is not null and a.search_vector @@ websearch_to_tsquery('english', v_search)))
            order by
              case when v_sort = 'updated_asc' then a.updated_at end asc,
              case when v_sort = 'published_desc' then a.published_at end desc nulls last,
              case when v_sort = 'created_desc' then a.created_at end desc,
              case when v_sort = 'created_asc' then a.created_at end asc,
              a.updated_at desc
            limit v_page_size offset v_offset
          ) sub;

          v_pagination := jsonb_build_object('page', v_page, 'page_size', v_page_size, 'total', v_total, 'total_pages', greatest(1, ceil(v_total::numeric / v_page_size)::integer));
        end if;

      when 'articles.get', 'seo.get' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          elsif not (v_article.author_id = p_user_id or (v_article.publication_id is not null and private.api_user_pub_role(p_user_id, v_article.publication_id) in ('owner', 'admin', 'editor'))) then
            v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to access this article.';
          else
            if p_action = 'seo.get' then
              v_data := jsonb_build_object('article_id', v_article.id, 'seo_title', v_article.seo_title, 'seo_description', v_article.seo_description, 'canonical_url', v_article.canonical_url, 'visibility', v_article.visibility, 'category_id', v_article.category_id, 'tags', coalesce((select jsonb_agg(t.name order by t.name) from public.article_tags at join public.tags t on t.id = at.tag_id where at.article_id = v_article.id), '[]'::jsonb));
            else v_data := private.api_article_to_json(v_article.id); end if;
          end if;
        end if;

      when 'articles.create' then
        v_title := btrim(coalesce(p_payload ->> 'title', ''));
        v_slug := private.api_slugify(nullif(btrim(coalesce(p_payload ->> 'slug', '')), ''), 198);
        v_excerpt := nullif(btrim(coalesce(p_payload ->> 'excerpt', '')), '');
        v_content := case when p_payload ? 'content' and jsonb_typeof(p_payload -> 'content') = 'object' then p_payload -> 'content' else '{"type":"doc","content":[]}'::jsonb end;
        v_art_status := lower(coalesce(nullif(btrim(coalesce(p_payload ->> 'status', '')), ''), 'draft'));
        v_visibility := lower(coalesce(nullif(btrim(coalesce(p_payload ->> 'visibility', '')), ''), 'public'));
        v_cover_url := nullif(btrim(coalesce(p_payload ->> 'cover_image_url', '')), '');
        v_seo_title := nullif(btrim(coalesce(p_payload ->> 'seo_title', '')), '');
        v_seo_description := nullif(btrim(coalesce(p_payload ->> 'seo_description', '')), '');
        v_canonical_url := nullif(btrim(coalesce(p_payload ->> 'canonical_url', '')), '');
        v_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        v_cat_id := private.safe_uuid(p_payload ->> 'category_id');

        if v_title = '' or char_length(v_title) > 200 then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Title must be between 1 and 200 characters.';
        elsif v_art_status not in ('draft', 'pending_review') then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Use publish_article or schedule_article to publish. Creation status must be draft or pending_review.';
        elsif v_visibility not in ('public', 'unlisted') then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Visibility must be public or unlisted.';
        elsif nullif(btrim(coalesce(p_payload ->> 'publication_id', '')), '') is not null and v_pub_id is null then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication_id.';
        elsif nullif(btrim(coalesce(p_payload ->> 'category_id', '')), '') is not null and v_cat_id is null then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid category_id.';
        else
          if v_pub_id is not null then
            v_role := private.api_user_pub_role(p_user_id, v_pub_id);
            if v_role is null then v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You are not a member of the target publication.'; end if;
          end if;
          if v_error_code is null then
            if v_slug is null then
              v_slug := coalesce(private.api_slugify(v_title, 180), 'article');
              if exists (select 1 from public.articles a where a.slug = v_slug and ((v_pub_id is null and a.publication_id is null and a.author_id = p_user_id) or (v_pub_id is not null and a.publication_id = v_pub_id))) then
                v_slug := left(v_slug, 180) || '-' || left(encode(extensions.gen_random_bytes(3), 'hex'), 6);
              end if;
            end if;
            insert into public.articles (author_id, publication_id, category_id, title, slug, excerpt, content, status, visibility, cover_image_url, seo_title, seo_description, canonical_url)
            values (p_user_id, v_pub_id, v_cat_id, v_title, v_slug, v_excerpt, v_content, v_art_status, v_visibility, v_cover_url, v_seo_title, v_seo_description, v_canonical_url)
            returning * into v_article;
            if p_payload ? 'tags' then perform private.api_sync_article_tags(v_article.id, p_payload -> 'tags'); end if;
            v_status := 201; v_data := private.api_article_to_json(v_article.id);
          end if;
        end if;

      when 'articles.update', 'seo.update', 'media.set_cover' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null then private.api_user_pub_role(p_user_id, v_article.publication_id) else null end;
            if not (v_article.author_id = p_user_id or v_role in ('owner', 'admin', 'editor')) then v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to update this article.';
            elsif p_action = 'media.set_cover' then
              v_cover_url := nullif(btrim(coalesce(p_payload ->> 'image_url', '')), '');
              if v_cover_url is null then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'image_url is required.';
              else
                v_cover_path := split_part(split_part(v_cover_url, '/storage/v1/object/public/article-images/', 2), '?', 1);
                if v_cover_path <> '' and position('..' in v_cover_path) = 0 and v_cover_path like p_user_id::text || '/%' then
                  update public.articles set cover_image_url = v_cover_url where id = v_article.id;
                  v_data := private.api_article_to_json(v_article.id);
                else
                  v_cover_path := split_part(split_part(v_cover_url, '/storage/v1/object/public/publication-assets/', 2), '?', 1);
                  v_pub_prefix_id := private.safe_uuid(split_part(v_cover_path, '/', 1));
                  if v_cover_path <> '' and position('..' in v_cover_path) = 0 and v_pub_prefix_id is not null and private.api_user_pub_role(p_user_id, v_pub_prefix_id) in ('owner', 'admin') then
                    update public.articles set cover_image_url = v_cover_url where id = v_article.id;
                    v_data := private.api_article_to_json(v_article.id);
                  else v_status := 403; v_error_code := 'UNTRUSTED_IMAGE_URL'; v_error_message := 'image_url must reference an image in your own article-images folder or a publication you own/admin.'; end if;
                end if;
              end if;
            else
              v_dest_pub_id := case when p_payload ? 'publication_id' then private.safe_uuid(p_payload ->> 'publication_id') else v_article.publication_id end;
              if p_payload ? 'publication_id' and nullif(btrim(coalesce(p_payload ->> 'publication_id', '')), '') is not null and v_dest_pub_id is null then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication_id.';
              elsif v_dest_pub_id is distinct from v_article.publication_id and v_dest_pub_id is not null then
                v_dest_role := private.api_user_pub_role(p_user_id, v_dest_pub_id);
                if v_dest_role is null then v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You are not a member of the destination publication.'; end if;
              end if;
              if v_error_code is null and p_payload ? 'status' then
                v_art_status := lower(btrim(coalesce(p_payload ->> 'status', '')));
                if v_art_status not in ('draft', 'pending_review', 'archived') then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Use publish_article, unpublish_article, or schedule_article to change publishing state.';
                elsif v_dest_pub_id is not null and coalesce(v_dest_role, v_role) = 'contributor' and v_art_status not in ('draft', 'pending_review') then v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'Contributors can only set status to draft or pending_review.'; end if;
              end if;
              if v_error_code is null then
                v_cat_id := case when p_payload ? 'category_id' then private.safe_uuid(p_payload ->> 'category_id') when v_dest_pub_id is distinct from v_article.publication_id and v_dest_pub_id is null then null else v_article.category_id end;
                update public.articles set
                  title = case when p_payload ? 'title' then btrim(coalesce(p_payload ->> 'title', '')) else title end,
                  slug = case when p_payload ? 'slug' then coalesce(private.api_slugify(p_payload ->> 'slug', 198), slug) else slug end,
                  excerpt = case when p_payload ? 'excerpt' then nullif(btrim(coalesce(p_payload ->> 'excerpt', '')), '') else excerpt end,
                  content = case when p_payload ? 'content' and jsonb_typeof(p_payload -> 'content') = 'object' then p_payload -> 'content' else content end,
                  publication_id = v_dest_pub_id, category_id = v_cat_id,
                  visibility = case when p_payload ? 'visibility' then lower(btrim(coalesce(p_payload ->> 'visibility', visibility))) else visibility end,
                  status = case when p_payload ? 'status' then lower(btrim(coalesce(p_payload ->> 'status', status))) else status end,
                  cover_image_url = case when p_payload ? 'cover_image_url' then nullif(btrim(coalesce(p_payload ->> 'cover_image_url', '')), '') else cover_image_url end,
                  seo_title = case when p_payload ? 'seo_title' then nullif(btrim(coalesce(p_payload ->> 'seo_title', '')), '') else seo_title end,
                  seo_description = case when p_payload ? 'seo_description' then nullif(btrim(coalesce(p_payload ->> 'seo_description', '')), '') else seo_description end,
                  canonical_url = case when p_payload ? 'canonical_url' then nullif(btrim(coalesce(p_payload ->> 'canonical_url', '')), '') else canonical_url end
                where id = v_article.id;
                if p_payload ? 'tags' then perform private.api_sync_article_tags(v_article.id, p_payload -> 'tags'); end if;
                v_data := private.api_article_to_json(v_article.id);
              end if;
            end if;
          end if;
        end if;

      when 'articles.delete' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null then private.api_user_pub_role(p_user_id, v_article.publication_id) else null end;
            if ((v_article.publication_id is null and v_article.author_id = p_user_id) or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor')) or (v_article.publication_id is not null and v_article.author_id = p_user_id and (v_role = 'author' or v_article.status = 'draft'))) then
              delete from public.articles where id = v_article.id; v_status := 204; v_data := jsonb_build_object('deleted', true, 'id', v_article.id);
            else v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to delete this article.'; end if;
          end if;
        end if;

      when 'articles.publish' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null then private.api_user_pub_role(p_user_id, v_article.publication_id) else null end;
            if not ((v_article.publication_id is null and v_article.author_id = p_user_id) or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor')) or (v_article.publication_id is not null and v_article.author_id = p_user_id and v_role = 'author')) then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to publish this article.';
            else
              v_visibility := lower(coalesce(nullif(btrim(coalesce(p_payload ->> 'visibility', '')), ''), v_article.visibility));
              v_plain_text := btrim(private.extract_tiptap_text(v_article.content));
              v_has_image := position('"type":"image"' in v_article.content::text) > 0;
              if v_visibility not in ('public', 'unlisted') then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Visibility must be public or unlisted.';
              elsif btrim(v_article.title) = '' then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Add an article title before publishing.';
              elsif v_plain_text = '' and not v_has_image then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Write some content or add an image before publishing.';
              else
                update public.articles set status = 'published', visibility = v_visibility, published_at = now(), scheduled_at = null, review_note = null,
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
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null then private.api_user_pub_role(p_user_id, v_article.publication_id) else null end;
            if not ((v_article.publication_id is null and v_article.author_id = p_user_id) or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor')) or (v_article.publication_id is not null and v_article.author_id = p_user_id and v_role = 'author')) then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to unpublish this article.';
            else update public.articles set status = 'draft', scheduled_at = null where id = v_article.id; v_data := private.api_article_to_json(v_article.id); end if;
          end if;
        end if;

      when 'articles.schedule' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article ID.';
        else
          select * into v_article from public.articles where id = v_article_id;
          if v_article.id is null then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Article not found.';
          else
            v_role := case when v_article.publication_id is not null then private.api_user_pub_role(p_user_id, v_article.publication_id) else null end;
            if not ((v_article.publication_id is null and v_article.author_id = p_user_id) or (v_article.publication_id is not null and v_role in ('owner', 'admin', 'editor')) or (v_article.publication_id is not null and v_article.author_id = p_user_id and v_role = 'author')) then
              v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to schedule this article.';
            else
              v_visibility := lower(coalesce(nullif(btrim(coalesce(p_payload ->> 'visibility', '')), ''), v_article.visibility));
              if nullif(btrim(coalesce(p_payload ->> 'scheduled_at', '')), '') is null then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'scheduled_at ISO timestamp is required.';
              else
                v_scheduled_at := (p_payload ->> 'scheduled_at')::timestamptz;
                v_plain_text := btrim(private.extract_tiptap_text(v_article.content));
                v_has_image := position('"type":"image"' in v_article.content::text) > 0;
                if v_scheduled_at <= now() + interval '30 seconds' then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'scheduled_at must be at least 30 seconds in the future.';
                elsif v_visibility not in ('public', 'unlisted') then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Visibility must be public or unlisted.';
                elsif btrim(v_article.title) = '' then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Add an article title before scheduling.';
                elsif v_plain_text = '' and not v_has_image then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Write some content or add an image before scheduling.';
                else
                  update public.articles set status = 'scheduled', visibility = v_visibility, scheduled_at = v_scheduled_at, review_note = null,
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
        if nullif(btrim(coalesce(p_payload ->> 'publication_id', '')), '') is not null and v_pub_id is null then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication_id.';
        elsif v_pub_id is not null then
          v_role := private.api_user_pub_role(p_user_id, v_pub_id);
          if v_role not in ('owner', 'admin') then v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'Owner or admin access is required to upload publication assets.';
          else v_data := jsonb_build_object('user_id', p_user_id, 'publication_id', v_pub_id, 'bucket', 'publication-assets'); end if;
        else v_data := jsonb_build_object('user_id', p_user_id, 'bucket', 'article-images'); end if;

      -- ======================================================================
      -- Engagement Actions (Bookmarks, Reactions, Comments, Follows, Feed, Notifs, History)
      -- ======================================================================

      when 'bookmarks.list' then
        v_page := greatest(1, coalesce((p_payload ->> 'page')::integer, 1));
        v_page_size := least(50, greatest(1, coalesce((p_payload ->> 'page_size')::integer, 20)));
        v_offset := (v_page - 1) * v_page_size;
        select count(*) into v_total from public.article_bookmarks ab
        join public.articles a on a.id = ab.article_id
        where ab.user_id = p_user_id and a.status = 'published';

        select coalesce(jsonb_agg(jsonb_build_object('bookmarked_at', s.created_at, 'article', private.api_article_to_json(s.article_id))), '[]'::jsonb)
        into v_data from (
          select ab.article_id, ab.created_at from public.article_bookmarks ab
          join public.articles a on a.id = ab.article_id
          where ab.user_id = p_user_id and a.status = 'published'
          order by ab.created_at desc limit v_page_size offset v_offset
        ) s;
        v_pagination := jsonb_build_object('page', v_page, 'page_size', v_page_size, 'total', v_total, 'total_pages', greatest(1, ceil(v_total::numeric / v_page_size)::integer));

      when 'bookmarks.add' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article_id.';
        elsif not private.is_article_readable_for_engagement(v_article_id) then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Published article not found.';
        else
          insert into public.article_bookmarks (user_id, article_id) values (p_user_id, v_article_id) on conflict (user_id, article_id) do nothing;
          v_data := jsonb_build_object('bookmarked', true, 'article_id', v_article_id);
        end if;

      when 'bookmarks.remove' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article_id.';
        else
          delete from public.article_bookmarks where user_id = p_user_id and article_id = v_article_id;
          v_data := jsonb_build_object('bookmarked', false, 'article_id', v_article_id);
        end if;

      when 'reactions.set' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        v_reaction_type := lower(btrim(coalesce(p_payload ->> 'reaction_type', 'like')));
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article_id.';
        elsif v_reaction_type not in ('like', 'clap') then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'reaction_type must be like or clap.';
        elsif not private.is_article_readable_for_engagement(v_article_id) then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Published article not found.';
        else
          insert into public.article_reactions (user_id, article_id, reaction_type)
          values (p_user_id, v_article_id, v_reaction_type)
          on conflict (user_id, article_id) do update set reaction_type = excluded.reaction_type;
          v_data := jsonb_build_object(
            'article_id', v_article_id, 'reaction_type', v_reaction_type,
            'like_count', (select count(*) from public.article_reactions where article_id = v_article_id and reaction_type = 'like'),
            'clap_count', (select count(*) from public.article_reactions where article_id = v_article_id and reaction_type = 'clap')
          );
        end if;

      when 'reactions.remove' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article_id.';
        else
          delete from public.article_reactions where user_id = p_user_id and article_id = v_article_id;
          v_data := jsonb_build_object(
            'article_id', v_article_id, 'reaction_type', null,
            'like_count', (select count(*) from public.article_reactions where article_id = v_article_id and reaction_type = 'like'),
            'clap_count', (select count(*) from public.article_reactions where article_id = v_article_id and reaction_type = 'clap')
          );
        end if;

      when 'comments.list' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        v_page := greatest(1, coalesce((p_payload ->> 'page')::integer, 1));
        v_page_size := least(50, greatest(1, coalesce((p_payload ->> 'page_size')::integer, 20)));
        v_offset := (v_page - 1) * v_page_size;
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article_id.';
        elsif not private.is_article_readable_for_engagement(v_article_id) then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Published article not found.';
        else
          select count(*) into v_total from public.comments c
          where c.article_id = v_article_id and (c.status in ('published', 'deleted') or c.author_id = p_user_id);

          select coalesce(jsonb_agg(
            jsonb_build_object(
              'id', s.id, 'article_id', s.article_id, 'parent_id', s.parent_id,
              'content', case when s.status = 'deleted' then '' else s.content end,
              'status', s.status, 'edited_at', s.edited_at, 'created_at', s.created_at,
              'author', jsonb_build_object('id', s.author_id, 'username', s.username, 'display_name', s.display_name, 'avatar_url', s.avatar_url),
              'reaction_count', (select count(*) from public.comment_reactions cr where cr.comment_id = s.id)
            ) order by s.created_at asc
          ), '[]'::jsonb) into v_data from (
            select c.id, c.article_id, c.parent_id, c.content, c.status, c.edited_at, c.created_at, c.author_id, p.username, p.display_name, p.avatar_url
            from public.comments c
            join public.profiles p on p.id = c.author_id
            where c.article_id = v_article_id and (c.status in ('published', 'deleted') or c.author_id = p_user_id)
            order by c.created_at asc limit v_page_size offset v_offset
          ) s;
          v_pagination := jsonb_build_object('page', v_page, 'page_size', v_page_size, 'total', v_total, 'total_pages', greatest(1, ceil(v_total::numeric / v_page_size)::integer));
        end if;

      when 'comments.create' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        v_parent_id := private.safe_uuid(p_payload ->> 'parent_id');
        v_comment_body := btrim(coalesce(p_payload ->> 'content', ''));
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article_id.';
        elsif nullif(btrim(coalesce(p_payload ->> 'parent_id', '')), '') is not null and v_parent_id is null then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid parent_id.';
        elsif v_comment_body = '' or char_length(v_comment_body) > 4000 then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Comment must be between 1 and 4000 characters.';
        elsif not private.is_article_readable_for_engagement(v_article_id) then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Published article not found.';
        else
          insert into public.comments (article_id, author_id, parent_id, content, status)
          values (v_article_id, p_user_id, v_parent_id, v_comment_body, 'published')
          returning * into v_comment;
          v_status := 201;
          v_data := jsonb_build_object('id', v_comment.id, 'article_id', v_comment.article_id, 'parent_id', v_comment.parent_id, 'content', v_comment.content, 'status', v_comment.status, 'created_at', v_comment.created_at);
        end if;

      when 'comments.update' then
        v_comment_id := private.safe_uuid(p_payload ->> 'comment_id');
        v_comment_body := btrim(coalesce(p_payload ->> 'content', ''));
        if v_comment_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid comment_id.';
        elsif v_comment_body = '' or char_length(v_comment_body) > 4000 then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Comment must be between 1 and 4000 characters.';
        else
          select * into v_comment from public.comments where id = v_comment_id;
          if v_comment.id is null then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Comment not found.';
          elsif v_comment.author_id <> p_user_id then v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You can only edit your own comments.';
          elsif v_comment.status = 'deleted' or v_comment.status = 'hidden' then v_status := 409; v_error_code := 'CONFLICT'; v_error_message := 'Deleted or hidden comments cannot be edited.';
          else
            update public.comments set content = v_comment_body where id = v_comment.id returning * into v_comment;
            v_data := jsonb_build_object('id', v_comment.id, 'content', v_comment.content, 'edited_at', v_comment.edited_at, 'updated_at', v_comment.updated_at);
          end if;
        end if;

      when 'comments.delete', 'comments.moderate' then
        v_comment_id := private.safe_uuid(p_payload ->> 'comment_id');
        if v_comment_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid comment_id.';
        else
          select * into v_comment from public.comments where id = v_comment_id;
          if v_comment.id is null then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Comment not found.';
          else
            select * into v_article from public.articles where id = v_comment.article_id;
            v_role := case when v_article.publication_id is not null then private.api_user_pub_role(p_user_id, v_article.publication_id) else null end;
            if p_action = 'comments.delete' then
              if v_comment.author_id = p_user_id or v_article.author_id = p_user_id or v_role in ('owner', 'admin', 'editor') then
                update public.comments set status = 'deleted', content = '' where id = v_comment.id returning * into v_comment;
                v_data := jsonb_build_object('id', v_comment.id, 'status', 'deleted');
              else v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'You do not have permission to delete this comment.'; end if;
            else
              v_mod_status := lower(btrim(coalesce(p_payload ->> 'status', '')));
              if v_mod_status not in ('pending', 'published', 'hidden', 'deleted') then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid moderation status.';
              elsif v_article.author_id = p_user_id or v_role in ('owner', 'admin', 'editor') then
                update public.comments set status = v_mod_status, moderated_by = p_user_id, moderated_at = now() where id = v_comment.id returning * into v_comment;
                v_data := jsonb_build_object('id', v_comment.id, 'status', v_comment.status, 'moderated_at', v_comment.moderated_at);
              else v_status := 403; v_error_code := 'FORBIDDEN'; v_error_message := 'Only the article author or publication editors/admins can moderate comments.'; end if;
            end if;
          end if;
        end if;

      when 'comments.react' then
        v_comment_id := private.safe_uuid(p_payload ->> 'comment_id');
        v_reaction_type := lower(btrim(coalesce(p_payload ->> 'reaction_type', 'like')));
        if v_comment_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid comment_id.';
        elsif v_reaction_type not in ('like', 'clap', 'none') then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'reaction_type must be like, clap, or none.';
        else
          select * into v_comment from public.comments where id = v_comment_id;
          if v_comment.id is null or v_comment.status <> 'published' or not private.is_article_readable_for_engagement(v_comment.article_id) then
            v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Comment not found.';
          elsif v_reaction_type = 'none' then
            delete from public.comment_reactions where user_id = p_user_id and comment_id = v_comment_id;
            v_data := jsonb_build_object('comment_id', v_comment_id, 'reaction_type', null, 'reaction_count', (select count(*) from public.comment_reactions where comment_id = v_comment_id));
          else
            insert into public.comment_reactions (user_id, comment_id, reaction_type) values (p_user_id, v_comment_id, v_reaction_type)
            on conflict (user_id, comment_id) do update set reaction_type = excluded.reaction_type;
            v_data := jsonb_build_object('comment_id', v_comment_id, 'reaction_type', v_reaction_type, 'reaction_count', (select count(*) from public.comment_reactions where comment_id = v_comment_id));
          end if;
        end if;

      when 'follows.follow_author', 'follows.unfollow_author' then
        v_target_user_id := private.safe_uuid(p_payload ->> 'user_id');
        if v_target_user_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid user_id.';
        elsif v_target_user_id = p_user_id then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'You cannot follow your own profile.';
        elsif not exists (select 1 from public.profiles where id = v_target_user_id) then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Author profile not found.';
        elsif p_action = 'follows.follow_author' then
          insert into public.user_follows (follower_id, following_id) values (p_user_id, v_target_user_id) on conflict (follower_id, following_id) do nothing;
          v_data := jsonb_build_object('following', true, 'user_id', v_target_user_id, 'follower_count', (select count(*) from public.user_follows where following_id = v_target_user_id));
        else
          delete from public.user_follows where follower_id = p_user_id and following_id = v_target_user_id;
          v_data := jsonb_build_object('following', false, 'user_id', v_target_user_id, 'follower_count', (select count(*) from public.user_follows where following_id = v_target_user_id));
        end if;

      when 'follows.follow_publication', 'follows.unfollow_publication' then
        v_pub_id := private.safe_uuid(p_payload ->> 'publication_id');
        if v_pub_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid publication_id.';
        elsif not exists (select 1 from public.publications where id = v_pub_id) then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Publication not found.';
        elsif p_action = 'follows.follow_publication' then
          insert into public.publication_follows (follower_id, publication_id) values (p_user_id, v_pub_id) on conflict (follower_id, publication_id) do nothing;
          v_data := jsonb_build_object('following', true, 'publication_id', v_pub_id, 'follower_count', (select count(*) from public.publication_follows where publication_id = v_pub_id));
        else
          delete from public.publication_follows where follower_id = p_user_id and publication_id = v_pub_id;
          v_data := jsonb_build_object('following', false, 'publication_id', v_pub_id, 'follower_count', (select count(*) from public.publication_follows where publication_id = v_pub_id));
        end if;

      when 'notifications.list' then
        v_page := greatest(1, coalesce((p_payload ->> 'page')::integer, 1));
        v_page_size := least(50, greatest(1, coalesce((p_payload ->> 'page_size')::integer, 20)));
        v_offset := (v_page - 1) * v_page_size;
        v_unread_only := coalesce((p_payload ->> 'unread_only')::boolean, false);
        select count(*) into v_total from public.notifications n where n.recipient_id = p_user_id and (not v_unread_only or n.read_at is null);
        select jsonb_build_object(
          'unread_count', (select count(*) from public.notifications where recipient_id = p_user_id and read_at is null),
          'items', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', n.id, 'type', n.type, 'article_id', n.article_id, 'comment_id', n.comment_id,
              'publication_id', n.publication_id, 'payload', n.payload, 'read_at', n.read_at, 'created_at', n.created_at
            ) order by n.created_at desc)
            from (select * from public.notifications where recipient_id = p_user_id and (not v_unread_only or read_at is null) order by created_at desc limit v_page_size offset v_offset) n
          ), '[]'::jsonb)
        ) into v_data;
        v_pagination := jsonb_build_object('page', v_page, 'page_size', v_page_size, 'total', v_total, 'total_pages', greatest(1, ceil(v_total::numeric / v_page_size)::integer));

      when 'notifications.mark_read' then
        v_notif_id := private.safe_uuid(p_payload ->> 'notification_id');
        if v_notif_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid notification_id.';
        else
          update public.notifications set read_at = coalesce(read_at, now()) where id = v_notif_id and recipient_id = p_user_id;
          if not found then v_status := 404; v_error_code := 'NOT_FOUND'; v_error_message := 'Notification not found.';
          else v_data := jsonb_build_object('id', v_notif_id, 'read', true); end if;
        end if;

      when 'notifications.mark_all_read' then
        update public.notifications set read_at = now() where recipient_id = p_user_id and read_at is null;
        v_data := jsonb_build_object('marked_all_read', true);

      when 'feed.list' then
        v_page := greatest(1, coalesce((p_payload ->> 'page')::integer, 1));
        v_page_size := least(50, greatest(1, coalesce((p_payload ->> 'page_size')::integer, 20)));
        v_offset := (v_page - 1) * v_page_size;
        select count(*) into v_total
        from public.articles a
        where a.status = 'published' and a.visibility = 'public' and a.published_at <= now()
          and (
            exists (select 1 from public.user_follows uf where uf.follower_id = p_user_id and uf.following_id = a.author_id)
            or (a.publication_id is not null and exists (select 1 from public.publication_follows pf where pf.follower_id = p_user_id and pf.publication_id = a.publication_id))
          );

        select coalesce(jsonb_agg(private.api_article_to_json(sub.id)), '[]'::jsonb) into v_data from (
          select a.id from public.articles a
          where a.status = 'published' and a.visibility = 'public' and a.published_at <= now()
            and (
              exists (select 1 from public.user_follows uf where uf.follower_id = p_user_id and uf.following_id = a.author_id)
              or (a.publication_id is not null and exists (select 1 from public.publication_follows pf where pf.follower_id = p_user_id and pf.publication_id = a.publication_id))
            )
          order by a.published_at desc limit v_page_size offset v_offset
        ) sub;
        v_pagination := jsonb_build_object('page', v_page, 'page_size', v_page_size, 'total', v_total, 'total_pages', greatest(1, ceil(v_total::numeric / v_page_size)::integer));

      when 'history.list' then
        v_page := greatest(1, coalesce((p_payload ->> 'page')::integer, 1));
        v_page_size := least(50, greatest(1, coalesce((p_payload ->> 'page_size')::integer, 20)));
        v_offset := (v_page - 1) * v_page_size;
        select count(*) into v_total from public.article_reading_history h join public.articles a on a.id = h.article_id where h.user_id = p_user_id and a.status = 'published';
        select coalesce(jsonb_agg(jsonb_build_object('last_read_at', s.last_read_at, 'read_count', s.read_count, 'article', private.api_article_to_json(s.article_id))), '[]'::jsonb)
        into v_data from (
          select h.article_id, h.last_read_at, h.read_count from public.article_reading_history h
          join public.articles a on a.id = h.article_id
          where h.user_id = p_user_id and a.status = 'published'
          order by h.last_read_at desc limit v_page_size offset v_offset
        ) s;
        v_pagination := jsonb_build_object('page', v_page, 'page_size', v_page_size, 'total', v_total, 'total_pages', greatest(1, ceil(v_total::numeric / v_page_size)::integer));

      when 'history.remove' then
        v_article_id := private.safe_uuid(p_payload ->> 'article_id');
        if v_article_id is null then v_status := 400; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Invalid article_id.';
        else delete from public.article_reading_history where user_id = p_user_id and article_id = v_article_id; v_data := jsonb_build_object('removed', true, 'article_id', v_article_id); end if;

      when 'history.clear' then
        delete from public.article_reading_history where user_id = p_user_id;
        v_data := jsonb_build_object('cleared', true);

      else
        v_status := 400; v_error_code := 'BAD_REQUEST'; v_error_message := 'Unsupported action.';
    end case;
  exception
    when unique_violation then v_status := 409; v_error_code := 'CONFLICT'; v_error_message := 'A resource with that unique identifier already exists.';
    when check_violation then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Request data failed database validation constraints.';
    when foreign_key_violation then v_status := 422; v_error_code := 'VALIDATION_ERROR'; v_error_message := 'Referenced resource does not exist.';
    when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then v_status := 400; v_error_code := 'BAD_REQUEST'; v_error_message := 'Invalid parameter format or timestamp.';
    when others then v_status := 500; v_error_code := 'INTERNAL_ERROR'; v_error_message := 'An internal error occurred while processing the request.';
  end;

  return jsonb_build_object('ok', v_error_code is null, 'status', v_status, 'error_code', v_error_code, 'error_message', v_error_message, 'data', v_data, 'pagination', v_pagination);
end;
$$;

revoke execute on function private.execute_user_action(uuid, text[], text, jsonb) from public, anon, authenticated;
