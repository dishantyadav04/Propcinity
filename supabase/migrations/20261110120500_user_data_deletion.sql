-- U7 — Account deletion
--
-- Buyer asks to delete their account:
--   * PII on their leads is anonymized immediately and the lead rows are kept
--     for 7 years for accounting/analytics. user_id is detached.
--   * Everything else the buyer owned is deleted.
--   * The auth.users row is removed by the API route via auth.admin.deleteUser
--     after this function returns (service-role only).
--
-- Additive and safe on a live database.

alter table leads
  add column if not exists anonymized_at timestamptz;

create index if not exists leads_anonymized_at_idx
  on leads (anonymized_at)
  where anonymized_at is not null;

create or replace function delete_user_data(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  leads_anonymized integer := 0;
  intents_deleted integer := 0;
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

  -- Keep the lead row (7-year retention) but strip PII and detach the account.
  update leads
     set name = 'Deleted user',
         phone = '0000000000',
         email = null,
         user_id = null,
         anonymized_at = now()
   where user_id = target_user_id
     and anonymized_at is null;
  get diagnostics leads_anonymized = row_count;

  delete from user_intents where user_id = target_user_id;
  get diagnostics intents_deleted = row_count;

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
    'intents_deleted', intents_deleted,
    'embeddings_deleted', embeddings_deleted,
    'saved_deleted', saved_deleted,
    'rejected_deleted', rejected_deleted,
    'chat_deleted', chat_deleted,
    'picks_deleted', picks_deleted,
    'profile_deleted', profile_deleted
  );
end;
$$;

-- Service-role only. Never callable by anon/authenticated clients.
revoke all on function delete_user_data(uuid) from public, anon, authenticated;
grant execute on function delete_user_data(uuid) to service_role;
