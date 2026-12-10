-- Keep receipt and stop serialization while releasing API capacity when a lock is busy.
-- The client retains the queued mutation and retries SQLSTATE 55P03 after a delay.
alter function public.apply_offline_stop_change_v1(uuid, uuid, text, text, jsonb, jsonb, uuid)
  set lock_timeout = '500ms';
