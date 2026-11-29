create table contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  city text,
  community text,          -- Iyer / Iyengar / Madhwa / Other
  tags text,               -- customer, purohit, cook, matrimony, donor...
  notes text,
  consent boolean default false,  -- opt-in for WhatsApp/messages
  created_at timestamptz default now()
);
alter table contacts enable row level security;
create policy "logged in users only" on contacts
  for all to authenticated using (true) with check (true);
