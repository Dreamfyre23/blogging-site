-- Migration 10: Run update_article_search_vector() as SECURITY DEFINER
-- Fixes 42501 ("permission denied for function extract_tiptap_text") when
-- authenticated users INSERT or UPDATE public.articles, while keeping
-- private.extract_tiptap_text revoked from public/anon/authenticated.

alter function private.update_article_search_vector() security definer;
revoke execute on function private.update_article_search_vector() from public, anon, authenticated;
