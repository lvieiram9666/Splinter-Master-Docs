create or replace function public.refund_ai_task(p_task_id uuid, p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  charged_action text;
  charged_day date;
begin
  update public.ai_tasks
  set refunded_at = now(),
      updated_at = now()
  where id = p_task_id
    and user_id = p_user_id
    and refunded_at is null
  returning action, (created_at at time zone 'America/Sao_Paulo')::date
    into charged_action, charged_day;

  if charged_action is null then
    return false;
  end if;

  update public.ai_usage
  set action_count = greatest(0, action_count - 1),
      transcription_count = greatest(0, transcription_count - case when charged_action = 'transcription' then 1 else 0 end),
      generation_count = greatest(0, generation_count - case when charged_action = 'generation' then 1 else 0 end),
      updated_at = now()
  where user_id = p_user_id
    and usage_date = charged_day;

  return true;
end
$function$;

revoke all on function public.refund_ai_task(uuid, uuid) from public, anon, authenticated;
grant execute on function public.refund_ai_task(uuid, uuid) to service_role;
