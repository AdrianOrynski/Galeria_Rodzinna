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

-- 5. Komentarze pod zdjęciami
--    Czytać i dodawać mogą zatwierdzeni; usuwać – tylko własne.
--    (Administrator usuwa dowolne w Table Editor.)
create table if not exists public.komentarze (
  id         bigint generated always as identity primary key,
  zdjecie    text not null check (length(zdjecie) between 1 and 50),
  autor      text not null check (length(trim(autor)) between 1 and 60),
  tresc      text not null check (length(trim(tresc)) between 1 and 1000),
  email      text not null default lower(auth.jwt() ->> 'email'),
  utworzono  timestamptz not null default now()
);
create index if not exists komentarze_zdjecie_idx on public.komentarze (zdjecie, utworzono);

alter table public.komentarze enable row level security;
grant select, insert, delete on public.komentarze to authenticated;

drop policy if exists "zatwierdzeni czytaja komentarze" on public.komentarze;
create policy "zatwierdzeni czytaja komentarze" on public.komentarze
  for select to authenticated
  using (public.ma_dostep());

drop policy if exists "zatwierdzeni dodaja komentarze" on public.komentarze;
create policy "zatwierdzeni dodaja komentarze" on public.komentarze
  for insert to authenticated
  with check (public.ma_dostep() and email = lower(auth.jwt() ->> 'email'));

drop policy if exists "autor usuwa swoj komentarz" on public.komentarze;
create policy "autor usuwa swoj komentarz" on public.komentarze
  for delete to authenticated
  using (email = lower(auth.jwt() ->> 'email'));

-- =====================================================================
-- 6. TY jako pierwszy zatwierdzony użytkownik.
--    Podmień adres TYLKO w oknie SQL Editora – nie zapisuj go w tym pliku,
--    bo repozytorium jest publiczne.
-- =====================================================================
insert into public.dostep (email, zatwierdzony)
values (lower('TWOJ_EMAIL@example.com'), true)
on conflict (email) do update set zatwierdzony = true;
