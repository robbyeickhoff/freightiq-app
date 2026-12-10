-- Public reads of published road data; writes remain privileged.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verified-navigation-data', 'verified-navigation-data', true, 2097152, array['application/json'])
on conflict (id) do nothing;
