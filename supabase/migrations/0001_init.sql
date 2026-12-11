-- BillCheck schema. Bill contents are encrypted by the app (AES-256-GCM)
-- before they reach the database; only non-sensitive bookkeeping columns
-- are stored in plain text. Row-level security limits every row and file
-- to its owner. Anonymous sign-ins must be enabled in Supabase Auth.

create table public.cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Auto-delete time; null when the person chose to save the case.
  expires_at timestamptz default (now() + interval '30 days'),
  saved boolean not null default false,
  status text not null default 'new',
  reminder_at timestamptz,
  enc text not null
);
create index cases_user_idx on public.cases (user_id, created_at desc);
create index cases_expires_idx on public.cases (expires_at) where expires_at is not null;
create index cases_reminder_idx on public.cases (reminder_at) where reminder_at is not null;

create table public.letters (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid boolean not null default false,
  amount_cents integer,
  stripe_session_id text,
  enc text not null
);
create index letters_case_idx on public.letters (case_id);

alter table public.cases enable row level security;
alter table public.letters enable row level security;

create policy "own cases: read" on public.cases for select to authenticated using (user_id = auth.uid());
create policy "own cases: create" on public.cases for insert to authenticated with check (user_id = auth.uid());
create policy "own cases: update" on public.cases for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own cases: delete" on public.cases for delete to authenticated using (user_id = auth.uid());

create policy "own letters: read" on public.letters for select to authenticated using (user_id = auth.uid());
-- New letters always start unpaid; only the Stripe webhook (service role) can mark them paid.
create policy "own letters: create" on public.letters for insert to authenticated
  with check (
    user_id = auth.uid() and paid = false and amount_cents is null
    and exists (select 1 from public.cases c where c.id = case_id and c.user_id = auth.uid())
  );
create policy "own letters: update" on public.letters for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own letters: delete" on public.letters for delete to authenticated using (user_id = auth.uid());

-- Users may edit their letter text, but never the payment columns.
revoke update on public.letters from authenticated, anon;
grant update (enc, stripe_session_id, updated_at) on public.letters to authenticated;
revoke all on public.cases, public.letters from anon;

-- Private, encrypted uploads, stored under <user id>/<case id>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('uploads', 'uploads', false, 15728640)
on conflict (id) do nothing;

create policy "own uploads: read" on storage.objects for select to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own uploads: create" on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own uploads: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
