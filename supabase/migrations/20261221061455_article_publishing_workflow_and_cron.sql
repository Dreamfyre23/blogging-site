-- Migration 6: Article publishing workflow, contributor review, category link,
-- throttled revisions, failure logs, and pg_cron scheduled publishing.

alter table public.articles
  add column if not exists category_id uuid references public.categories (id) on delete set null,
  add column if not exists review_note text,
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null,
  add column if not exists reviewed_at timestamptz;

create index if not exists idx_articles_category_id
  on public.articles (category_id)
  where category_id is not null;

create index if not exists idx_articles_pending_review
  on public.articles (publication_id, submitted_at asc)
  where status = 'pending_review';

alter table public.articles drop constraint if exists articles_status_check;
alter table public.articles
  add constraint articles_status_check
  check (status in ('draft', 'pending_review', 'published', 'scheduled', 'archived'));

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'articles_review_note_length'
      and conrelid = 'public.articles'::regclass
  ) then
    alter table public.articles
      add constraint articles_review_note_length
      check (review_note is null or char_length(review_note) <= 1000);
  end if;
end $$;

create or replace function private.enforce_article_workflow_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cat_pub_id uuid;
begin
  if new.category_id is not null then
    if new.publication_id is null then
      raise exception 'A category can only be assigned to a publication article.'
        using errcode = '23514';
    end if;

    select c.publication_id into v_cat_pub_id
    from public.categories c
    where c.id = new.category_id;

    if v_cat_pub_id is null or v_cat_pub_id <> new.publication_id then
      raise exception 'Selected category does not belong to the chosen publication.'
        using errcode = '23514';
    end if;
  end if;

  if tg_op = 'INSERT' then
    if new.status = 'pending_review' and new.submitted_at is null then
      new.submitted_at = now();
    end if;
    if new.status = 'published' and new.published_at is null then
      new.published_at = now();
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status = 'pending_review' and old.status <> 'pending_review' then
      new.submitted_at = now();
      new.review_note = null;
    end if;

    if new.status in ('published', 'scheduled') and old.status = 'pending_review' then
      new.reviewed_by = coalesce((select auth.uid()), old.reviewed_by);
      new.reviewed_at = now();
      new.review_note = null;
    end if;

    if new.status = 'draft' and old.status = 'pending_review' then
      new.reviewed_by = coalesce((select auth.uid()), old.reviewed_by);
      new.reviewed_at = now();
    end if;

    if new.status = 'published' and new.published_at is null then
      new.published_at = now();
    end if;

    if new.status <> 'scheduled' then
      new.scheduled_at = null;
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function private.enforce_article_workflow_rules() from public, anon, authenticated;

drop trigger if exists trg_articles_workflow_rules on public.articles;
create trigger trg_articles_workflow_rules
  before insert or update on public.articles
  for each row execute function private.enforce_article_workflow_rules();

create or replace function private.save_article_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status_changed boolean := old.status is distinct from new.status;
  v_content_changed boolean := old.title is distinct from new.title or old.content is distinct from new.content;
  v_recent_exists boolean := false;
begin
  if not v_content_changed and not v_status_changed then
    return new;
  end if;

  if not v_status_changed then
    select exists (
      select 1
      from public.article_revisions r
      where r.article_id = old.id
        and r.created_at > now() - interval '5 minutes'
    ) into v_recent_exists;

    if v_recent_exists then
      return new;
    end if;
  end if;

  insert into public.article_revisions (article_id, editor_id, title, content)
  values (
    old.id,
    coalesce((select auth.uid()), old.author_id),
    old.title,
    old.content
  );

  return new;
end;
$$;

revoke execute on function private.save_article_revision() from public, anon, authenticated;

drop policy if exists "articles_insert_authorized" on public.articles;
drop policy if exists "articles_update_authorized" on public.articles;
drop policy if exists "articles_delete_authorized" on public.articles;

create policy "articles_insert_authorized"
  on public.articles for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      publication_id is null
      or (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor', 'author']))
      or (
        (select private.has_publication_role(publication_id, array['contributor']))
        and status in ('draft', 'pending_review')
      )
    )
  );

create policy "articles_update_authorized"
  on public.articles for update to authenticated
  using (
    author_id = (select auth.uid())
    or (
      publication_id is not null
      and (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
    )
  )
  with check (
    (publication_id is null and author_id = (select auth.uid()))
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
          and status in ('draft', 'pending_review')
        )
      )
    )
  );

create policy "articles_delete_authorized"
  on public.articles for delete to authenticated
  using (
    (publication_id is null and author_id = (select auth.uid()))
    or (
      publication_id is not null
      and (
        (select private.has_publication_role(publication_id, array['owner', 'admin', 'editor']))
        or (
          author_id = (select auth.uid())
          and (
            (select private.has_publication_role(publication_id, array['author']))
            or status = 'draft'
          )
        )
      )
    )
  );

create extension if not exists pg_cron;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname = 'publish-due-scheduled-articles';
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'publish-due-scheduled-articles',
    '* * * * *',
    $cron$select private.publish_due_scheduled_articles();$cron$
  );
end $$;
