-- Opt-in account storage for a buyer's personal finance profile.
-- Only the authenticated owner can read, insert, update, or delete their row.
-- No admin or builder access from the app; deleting the account or withdrawing
-- consent deletes the row.

create table if not exists public.user_finance_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  finance_data jsonb not null,
  consent_at   timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.user_finance_profiles enable row level security;

revoke all on public.user_finance_profiles from anon;
grant select, insert, update, delete on public.user_finance_profiles to authenticated;

drop policy if exists "user_finance_profiles_select_own" on public.user_finance_profiles;
create policy "user_finance_profiles_select_own"
  on public.user_finance_profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_finance_profiles_insert_own" on public.user_finance_profiles;
create policy "user_finance_profiles_insert_own"
  on public.user_finance_profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_finance_profiles_update_own" on public.user_finance_profiles;
create policy "user_finance_profiles_update_own"
  on public.user_finance_profiles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_finance_profiles_delete_own" on public.user_finance_profiles;
create policy "user_finance_profiles_delete_own"
  on public.user_finance_profiles
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.delete_user_data(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  leads_anonymized integer := 0;
  loan_apps_anonymized integer := 0;
  intents_deleted integer := 0;
  finance_profiles_deleted integer := 0;
  embeddings_deleted integer := 0;
  saved_deleted integer := 0;
  rejected_deleted integer := 0;
  chat_deleted integer := 0;
  picks_deleted integer := 0;
  profile_deleted integer := 0;
begin
  if target_user_id is null then
    raise exception 'target_user_id is required';
  end if;

  update leads
     set name = 'Deleted user',
         phone = '0000000000',
         email = null,
         finance_snapshot = null,
         finance_consent_at = null,
         user_id = null,
         anonymized_at = now()
   where user_id = target_user_id
     and anonymized_at is null;
  get diagnostics leads_anonymized = row_count;

  update loan_applications
     set name = 'Deleted user',
         phone = '0000000000',
         user_id = null,
         status = case when status not in ('disbursed','rejected','withdrawn') then 'withdrawn' else status end
   where user_id = target_user_id;
  get diagnostics loan_apps_anonymized = row_count;

  delete from user_intents where user_id = target_user_id;
  get diagnostics intents_deleted = row_count;

  delete from user_finance_profiles where user_id = target_user_id;
  get diagnostics finance_profiles_deleted = row_count;

  delete from user_intent_embeddings where user_id = target_user_id;
  get diagnostics embeddings_deleted = row_count;

  delete from saved_projects where user_id = target_user_id;
  get diagnostics saved_deleted = row_count;

  delete from rejected_projects where user_id = target_user_id;
  get diagnostics rejected_deleted = row_count;

  delete from ai_chat_messages where user_id = target_user_id;
  get diagnostics chat_deleted = row_count;

  delete from user_dashboard_picks where user_id = target_user_id;
  get diagnostics picks_deleted = row_count;

  delete from user_profiles where id = target_user_id;
  get diagnostics profile_deleted = row_count;

  return jsonb_build_object(
    'leads_anonymized', leads_anonymized,
    'loan_apps_anonymized', loan_apps_anonymized,
    'intents_deleted', intents_deleted,
    'finance_profiles_deleted', finance_profiles_deleted,
    'embeddings_deleted', embeddings_deleted,
    'saved_deleted', saved_deleted,
    'rejected_deleted', rejected_deleted,
    'chat_deleted', chat_deleted,
    'picks_deleted', picks_deleted,
    'profile_deleted', profile_deleted
  );
end;
$function$;

notify pgrst, 'reload schema';
