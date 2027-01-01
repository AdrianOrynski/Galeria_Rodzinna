// =====================================================================
//  Ustawienia strony. Te dwie wartości skopiujesz z Supabase:
//  Project Settings → API (lub przycisk "Connect").
//  Klucz "anon / publishable" JEST przeznaczony do umieszczenia na stronie –
//  bezpieczeństwo zapewniają reguły z pliku supabase/ustawienia.sql.
//  NIGDY nie wklejaj tu klucza "service_role" / "secret".
// =====================================================================
export const SUPABASE_URL = "https://TWOJ-PROJEKT.supabase.co";
export const SUPABASE_KLUCZ = "TWOJ-KLUCZ-ANON";

// Nazwa magazynu i folderów w Supabase Storage
export const MAGAZYN = "zdjecia";
export const FOLDER_PELNE = "pelne";         // XXX.jpg i XXXczat.jpg
export const FOLDER_MINIATURY = "miniatury"; // XXX.jpg i XXXczat.jpg (małe)
export const PLIK_LISTY = "lista.json";      // lista zdjęć (w głównym folderze magazynu)

// Nazwy albumów wg pierwszej litery pliku. Zmień na dowolne, np. "Dziadkowie".
export const ALBUMY = {
  A: "Album A",
  B: "Album B",
  C: "Album C",
  D: "Album D",
  E: "Album E",
  F: "Album F",
};
