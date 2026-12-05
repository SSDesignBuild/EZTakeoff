-- Private Telegram message bridge for staff approvals and completion updates.
-- The webhook and sender use service_role through Netlify Functions. Browser
-- clients only receive the staff-gated inbox RPC; no client can read or write
-- this table directly.

create table ez_private.telegram_messages (
  id bigint generated always as identity primary key,
  provider text not null default 'telegram' check(provider='telegram'),
  direction text not null check(direction in ('inbound','outbound')),
  external_id text not null,
  chat_id text not null check(length(chat_id) between 1 and 80),
  message_id bigint,
  sender_id text,
  sender_name text,
  message_text text not null check(length(message_text) between 1 and 4096),
  status text not null default 'received' check(status in ('received','sent','failed')),
  metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(metadata)='object' and octet_length(metadata::text)<=16384),
  created_at timestamptz not null default now(),
  unique(provider,direction,external_id)
);
create index telegram_messages_chat_created on ez_private.telegram_messages(chat_id,created_at desc);
alter table ez_private.telegram_messages enable row level security;
revoke all on ez_private.telegram_messages from public, anon, authenticated;

create function ez_private.telegram_ingest(
  p_update_id bigint,
  p_chat_id text,
  p_message_id bigint,
  p_sender_id text,
  p_sender_name text,
  p_text text,
  p_metadata jsonb
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare saved_id bigint;
begin
  if p_update_id is null or p_update_id < 0 or p_chat_id is null or length(p_chat_id) not between 1 and 80
    or p_text is null or length(p_text) not between 1 and 4096
    or p_metadata is null or jsonb_typeof(p_metadata)<>'object' or octet_length(p_metadata::text)>16384 then
    raise exception 'Invalid Telegram message';
  end if;
  insert into ez_private.telegram_messages(
    direction,external_id,chat_id,message_id,sender_id,sender_name,message_text,status,metadata
  ) values (
    'inbound',p_update_id::text,p_chat_id,p_message_id,p_sender_id,p_sender_name,p_text,'received',p_metadata
  ) on conflict (provider,direction,external_id) do nothing returning id into saved_id;
  return jsonb_build_object('stored',saved_id is not null,'id',saved_id);
end
$$;

create function ez_private.telegram_log_outbound(
  p_chat_id text,
  p_message_id bigint,
  p_text text,
  p_metadata jsonb
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare saved_id bigint;
begin
  if p_chat_id is null or length(p_chat_id) not between 1 and 80
    or p_text is null or length(p_text) not between 1 and 4096
    or p_metadata is null or jsonb_typeof(p_metadata)<>'object' or octet_length(p_metadata::text)>16384 then
    raise exception 'Invalid Telegram outbound message';
  end if;
  insert into ez_private.telegram_messages(
    direction,external_id,chat_id,message_id,message_text,status,metadata
  ) values (
    'outbound',coalesce(p_message_id::text,extensions.gen_random_uuid()::text),p_chat_id,p_message_id,p_text,'sent',p_metadata
  ) on conflict (provider,direction,external_id) do nothing returning id into saved_id;
  return jsonb_build_object('stored',saved_id is not null,'id',saved_id);
end
$$;

create function ez_private.telegram_inbox(p_limit integer default 50)
returns jsonb
language plpgsql security definer stable set search_path=''
as $$
declare payload jsonb;
begin
  if (select auth.uid()) is null or not exists(select from ez_private.staff where user_id=(select auth.uid())) then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(rows) order by rows.created_at desc),'[]'::jsonb) into payload
    from (
      select id,direction,chat_id,message_id,sender_id,sender_name,message_text,status,metadata,created_at
        from ez_private.telegram_messages
       order by created_at desc
       limit least(greatest(coalesce(p_limit,50),1),200)
    ) rows;
  return payload;
end
$$;

create function public.ez_telegram_inbox(p_limit integer default 50)
returns jsonb language sql security invoker set search_path=''
as $$ select ez_private.telegram_inbox(p_limit) $$;
create function public.ez_telegram_ingest(
  p_update_id bigint,p_chat_id text,p_message_id bigint,p_sender_id text,p_sender_name text,p_text text,p_metadata jsonb
) returns jsonb language sql security invoker set search_path=''
as $$ select ez_private.telegram_ingest(p_update_id,p_chat_id,p_message_id,p_sender_id,p_sender_name,p_text,p_metadata) $$;
create function public.ez_telegram_log_outbound(
  p_chat_id text,p_message_id bigint,p_text text,p_metadata jsonb
) returns jsonb language sql security invoker set search_path=''
as $$ select ez_private.telegram_log_outbound(p_chat_id,p_message_id,p_text,p_metadata) $$;

revoke all on function ez_private.telegram_ingest(bigint,text,bigint,text,text,text,jsonb),
  ez_private.telegram_log_outbound(text,bigint,text,jsonb),ez_private.telegram_inbox(integer),
  public.ez_telegram_ingest(bigint,text,bigint,text,text,text,jsonb),
  public.ez_telegram_log_outbound(text,bigint,text,jsonb),public.ez_telegram_inbox(integer)
  from public,anon,authenticated;
grant execute on function ez_private.telegram_ingest(bigint,text,bigint,text,text,text,jsonb),
  ez_private.telegram_log_outbound(text,bigint,text,jsonb),
  public.ez_telegram_ingest(bigint,text,bigint,text,text,text,jsonb),
  public.ez_telegram_log_outbound(text,bigint,text,jsonb) to service_role;
grant execute on function ez_private.telegram_inbox(integer),public.ez_telegram_inbox(integer) to authenticated;
