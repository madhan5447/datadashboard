-- OLD table already irukku na (migration): idhu mattum run pannu
alter table contacts
  add column if not exists address text,
  add column if not exists gender text,
  add column if not exists state text,
  add column if not exists pincode text,
  add column if not exists source text;
alter table contacts
  drop column if exists community,
  drop column if exists tags,
  drop column if exists notes,
  drop column if exists consent;
notify pgrst, 'reload schema';

-- NEW project na (fresh): idhu run pannu
-- create table contacts (
--   id uuid primary key default gen_random_uuid(),
--   name text not null, address text, gender text, state text, city text,
--   pincode text, phone text, source text, email text,
--   created_at timestamptz default now());
-- alter table contacts enable row level security;
-- create policy "logged in users only" on contacts for all to authenticated using (true) with check (true);
-- grant usage on schema public to authenticated;
-- grant select, insert, update, delete on public.contacts to authenticated;
