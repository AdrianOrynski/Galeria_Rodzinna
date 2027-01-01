-- =====================================================================
--  Galeria Rodzinna – ustawienia Supabase
--  Wklej w: Supabase → SQL Editor → New query → Run
--  Skrypt można uruchamiać wielokrotnie.
-- =====================================================================

-- Publiczny magazyn na zdjęcia: pliki można oglądać bez logowania,
-- ale nikt poza właścicielem projektu nie może ich dodawać, zmieniać
-- ani wyświetlić listy plików.
insert into storage.buckets (id, name, public)
values ('zdjecia', 'zdjecia', true)
on conflict (id) do update set public = true;
