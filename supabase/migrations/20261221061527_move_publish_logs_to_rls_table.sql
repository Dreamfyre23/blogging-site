-- Migration 7: Replace SECURITY DEFINER failure-log RPC with RLS-protected table
drop function if exists public.get_scheduled_publish_failures();

create table public.scheduled_publish_logs (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  attempted_at timestamptz not null default now(),
  status text not null check (status in ('published', 'failed')),
  error_message text
);

create index idx_scheduled_publish_logs_article
  on public.scheduled_publish_logs (article_id, attempted_at desc);

alter table public.scheduled_publish_logs enable row level security;

revoke all on table public.scheduled_publish_logs from anon, authenticated;
grant select on table public.scheduled_publish_logs to authenticated;

create policy "scheduled_publish_logs_select_authorized"
  on public.scheduled_publish_logs
  for select
  to authenticated
  using ((select private.can_read_article_revision(article_id)));

create or replace function private.publish_due_scheduled_articles()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_published_count integer := 0;
  v_author_has_permission boolean;
begin
  for v_row in
    select a.id, a.author_id, a.publication_id, a.title, a.scheduled_at, a.published_at
    from public.articles a
    where a.status = 'scheduled'
      and a.scheduled_at is not null
      and a.scheduled_at <= now()
    order by a.scheduled_at asc
    for update skip locked
  loop
    begin
      if char_length(btrim(coalesce(v_row.title, ''))) = 0 then
        raise exception 'Article title cannot be empty when publishing.';
      end if;

      if v_row.publication_id is not null then
        select exists (
          select 1
          from public.publication_members pm
          where pm.publication_id = v_row.publication_id
            and pm.user_id = v_row.author_id
            and pm.role in ('owner', 'admin', 'editor', 'author')
        ) into v_author_has_permission;

        if not v_author_has_permission then
          raise exception 'Author no longer holds publishing permission for this publication.';
        end if;
      end if;

      update public.articles
      set status = 'published',
          published_at = coalesce(v_row.published_at, now()),
          scheduled_at = null
      where id = v_row.id
        and status = 'scheduled';

      insert into public.scheduled_publish_logs (article_id, status, error_message)
      values (v_row.id, 'published', null);

      v_published_count := v_published_count + 1;
    exception when others then
      insert into public.scheduled_publish_logs (article_id, status, error_message)
      values (v_row.id, 'failed', left(sqlerrm, 500));
    end;
  end loop;

  return v_published_count;
end;
$$;

revoke execute on function private.publish_due_scheduled_articles() from public, anon, authenticated;

drop table if exists private.scheduled_publish_logs;
