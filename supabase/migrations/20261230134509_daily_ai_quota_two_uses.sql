create or replace function public.consume_ai_action(p_user_id uuid, p_action text)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  used integer;
begin
  if p_action not in ('generation', 'transcription') then
    raise exception 'invalid action';
  end if;

  insert into public.ai_usage (
    user_id, usage_date, action_count, transcription_count, generation_count
  )
  values (
    p_user_id,
    (now() at time zone 'America/Sao_Paulo')::date,
    0, 0, 0
  )
  on conflict (user_id, usage_date) do nothing;

  update public.ai_usage
  set action_count = action_count + 1,
      transcription_count = transcription_count + case when p_action = 'transcription' then 1 else 0 end,
      generation_count = generation_count + case when p_action = 'generation' then 1 else 0 end,
      updated_at = now()
  where user_id = p_user_id
    and usage_date = (now() at time zone 'America/Sao_Paulo')::date
    and action_count < 2
  returning action_count into used;

  if used is null then
    raise exception 'DAILY_LIMIT';
  end if;

  return (2 - used) * 10;
end
$function$;

create or replace function public.current_ai_actions(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $function$
  select greatest(0, 2 - coalesce(
    (
      select action_count
      from public.ai_usage
      where user_id = p_user_id
        and usage_date = (now() at time zone 'America/Sao_Paulo')::date
    ),
    0
  )) * 10
$function$;
