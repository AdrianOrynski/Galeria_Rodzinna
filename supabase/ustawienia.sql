-- =====================================================================
--  Galeria Rodzinna – ustawienia Supabase
--  Wklej CAŁOŚĆ w: Supabase → SQL Editor → New query → Run
--  Skrypt można uruchamiać wielokrotnie.
-- =====================================================================

-- 1. Prywatny magazyn na zdjęcia (public = false → bez logowania nic nie widać)
insert into storage.buckets (id, name, public)
values ('zdjecia', 'zdjecia', false)
on conflict (id) do update set public = false;

-- 2. Lista osób z dostępem.
--    zatwierdzony = true  → widzi zdjęcia
--    zatwierdzony = false → prośba czeka na Twoją decyzję
create table if not exists public.dostep (
  email       text primary key,
  zatwierdzony boolean not null default false,
  utworzono   timestamptz not null default now()
);

alter table public.dostep enable row level security;
grant select, insert on public.dostep to authenticated;

-- Zalogowany widzi tylko swój wiersz
drop policy if exists "czytaj swoj wiersz" on public.dostep;
create policy "czytaj swoj wiersz" on public.dostep
  for select to authenticated
  using (email = lower(auth.jwt() ->> 'email'));

-- Zalogowany może złożyć prośbę tylko dla siebie i tylko niezatwierdzoną
drop policy if exists "zglos prosbe" on public.dostep;
create policy "zglos prosbe" on public.dostep
  for insert to authenticated
  with check (email = lower(auth.jwt() ->> 'email') and zatwierdzony = false);

-- 3. Funkcja: czy zalogowana osoba ma zatwierdzony dostęp?
create or replace function public.ma_dostep()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.dostep
    where email = lower(auth.jwt() ->> 'email') and zatwierdzony
  );
$$;
revoke execute on function public.ma_dostep() from public, anon;
grant execute on function public.ma_dostep() to authenticated;

-- 4. Zdjęcia może czytać tylko zatwierdzona osoba
drop policy if exists "zatwierdzeni czytaja zdjecia" on storage.objects;
create policy "zatwierdzeni czytaja zdjecia" on storage.objects
  for select to authenticated
  using (bucket_id = 'zdjecia' and public.ma_dostep());

-- =====================================================================
-- 5. TY jako pierwszy zatwierdzony użytkownik.
--    Podmień adres TYLKO w oknie SQL Editora – nie zapisuj go w tym pliku,
--    bo repozytorium jest publiczne.
-- =====================================================================
insert into public.dostep (email, zatwierdzony)
values (lower('TWOJ_EMAIL@example.com'), true)
on conflict (email) do update set zatwierdzony = true;
