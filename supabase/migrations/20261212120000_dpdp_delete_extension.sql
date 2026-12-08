-- Phase 7: Extend DPDP Act 2023 account deletion RPC to cover consulting platform tables.
-- Deleting `cases` automatically cascades to: case_events, case_messages,
-- advisor_private_notes, verification_summaries, case_documents, case_negotiations,
-- case_tracking_milestones, and case_snagging_items.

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
  buyer_profiles_deleted integer := 0;
  cases_deleted integer := 0;
begin
  if target_user_id is null then
    raise exception 'target_user_id is required';
  end if;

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

  delete from buyer_profiles where user_id = target_user_id;
  get diagnostics buyer_profiles_deleted = row_count;

  delete from cases where buyer_id = target_user_id;
  get diagnostics cases_deleted = row_count;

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
    'buyer_profiles_deleted', buyer_profiles_deleted,
    'cases_deleted', cases_deleted,
    'profile_deleted', profile_deleted
  );
end;
$$;

revoke all on function delete_user_data(uuid) from public, anon, authenticated;
grant execute on function delete_user_data(uuid) to service_role;
