-- Accounts for the Agape Bible app (optional). Run this once in the Supabase SQL editor.
-- Each signed-in reader has one row: their preferences, bookmarks / highlights / notes, reading plan,
-- history and profile, as one JSON document. Row Level Security lets a reader see and change only their own row.

create table if not exists public.user_data (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

drop policy if exists "read own data" on public.user_data;
create policy "read own data" on public.user_data
  for select using (auth.uid() = user_id);

drop policy if exists "insert own data" on public.user_data;
create policy "insert own data" on public.user_data
  for insert with check (auth.uid() = user_id);

drop policy if exists "update own data" on public.user_data;
create policy "update own data" on public.user_data
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "delete own data" on public.user_data;
create policy "delete own data" on public.user_data
  for delete using (auth.uid() = user_id);

-- Deleting an account from inside the app (App Store rule 5.1.1(v)). The app calls
-- POST /rest/v1/rpc/delete_account with the reader's own session; the function removes only that reader
-- (auth.uid()), and their user_data row goes with it (on delete cascade).
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
