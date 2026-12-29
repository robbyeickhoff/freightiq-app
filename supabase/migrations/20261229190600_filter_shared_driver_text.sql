-- Only new or changed shared text. AFTER observes the actual operation on
-- upsert and can roll back the write without flagging unchanged legacy text.
create function private.check_shared_driver_text()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  field_name text;
  body text;
  normalized text;
  current_fields jsonb := to_jsonb(new);
  prior_fields jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
begin
  foreach field_name in array tg_argv loop
    body := current_fields ->> field_name;
    continue when body is null or body is not distinct from (prior_fields ->> field_name);

    -- Keep multiline directions and the existing field limits and access-code warning.
    if translate(body, E'\r\n\t', '') ~ '[[:cntrl:]]' then
      raise exception using errcode = '22023',
        message = 'Remove hidden control characters and try again.';
    end if;
    normalized := lower(btrim(regexp_replace(body, '[[:space:]]+', ' ', 'g')));
    -- Deliberately narrow. Allow quoted incidents, road hazards, profanity,
    -- receiving contacts and ordinary links. No external calls or text log.
    if normalized ~ '(^|[.!?] )(i will|i[''’]ll|i am going to|i[''’]m gonna) (kill|shoot|stab) (you|the driver|the receiver)( at | when | if | today| tonight|[.!?,]|$)'
       or normalized ~ '(^|[.!?] )(you are |you[''’]re |you )(a |an )?(fucking )?(nigger|faggot|kike)([.!?, ]|$)'
       or (normalized ~ '(https?://|www\.)' and
           normalized ~ '(guaranteed (crypto|bitcoin) (profits|returns)|claim (your )?free bitcoin now)') then
      -- The offline queue treats 22023 as a review item rather than retrying forever.
      raise exception using errcode = '22023',
        message = 'Remove direct threats, personal attacks or spam and try again.';
    end if;
  end loop;
  return null;
end;
$$;

revoke all on function private.check_shared_driver_text() from public, anon, authenticated;

create trigger check_shared_report_text
after insert or update of notes, approach_hint, deliver_from_details, check_in_notes
on public.mfi_reports for each row
execute function private.check_shared_driver_text('notes', 'approach_hint', 'deliver_from_details', 'check_in_notes');

create trigger check_operations_message
after insert or update of message on public.operations_updates for each row
execute function private.check_shared_driver_text('message');
