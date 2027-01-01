// =====================================================================
//  Ustawienia strony.
//  Adres projektu Supabase: Project Settings → General → Project ID
//  (https://<Project ID>.supabase.co). Magazyn "zdjecia" musi być publiczny.
// =====================================================================
export const SUPABASE_URL = "https://lovgwhtexbewadudzgat.supabase.co";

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
