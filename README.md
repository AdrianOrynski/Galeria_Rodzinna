# Galeria Rodzinna

Galeria starych fotografii w stylu albumu rodzinnego. Obok każdego czarno-białego oryginału
leży jego pokolorowana wersja, a suwak pozwala płynnie porównać jedno z drugim.

Strona jest statyczna i działa na **GitHub Pages**. Zdjęcia leżą w magazynie **Supabase**,
więc **nie ma ich w repozytorium**. Galerię może oglądać każdy, kto ma link, bez logowania.
Strona nie jest indeksowana przez wyszukiwarki (`noindex`).

## Możliwości

- **Wygląd albumu:** skórzana okładka, kartki z postarzanego papieru, odbitki w papierowych
  narożnikach i odręczne podpisy.
- **Miniatury:** czarno-białe, po najechaniu myszką płynnie nabierają koloru.
- **Porównanie suwakiem:** przeciąganie myszką lub palcem, obsługa klawiatury, przejście do
  poprzedniego i następnego zdjęcia.
- **Albumy i podpisy:** albumy tworzą się według pierwszej litery nazwy pliku, podpisy pod
  zdjęciami są opcjonalne.
- **Różne ekrany:** strona działa na komputerze i na telefonie.
- **Bez kompilacji:** czysty HTML, CSS i JavaScript, bez npm i bez budowania.

## Jak to działa

```
 Przeglądarka ──► GitHub Pages        index.html, css, js
      │
      └────────► Supabase Storage    publiczny magazyn "zdjecia"
                                       ├─ lista.json
                                       ├─ pelne/
                                       └─ miniatury/
```

## Struktura projektu

```
index.html               strona
css/styl.css             wygląd
js/aplikacja.js          galeria i suwak
js/konfiguracja.js       adres projektu Supabase, nazwy albumów
supabase/ustawienia.sql  utworzenie publicznego magazynu na zdjęcia
narzedzia/miniatury.py   przygotowuje miniatury i listę zdjęć do wgrania
```

## Przygotowanie zdjęć

Każde zdjęcie to para plików o tej samej nazwie:

| Plik          | Zawartość               |
|---------------|-------------------------|
| `A001.jpg`    | oryginał czarno-biały   |
| `A001czat.jpg`| wersja pokolorowana     |

Pierwsza litera nazwy wyznacza album (`A…`, `B…`, …). Nazwy albumów ustawia się w
`js/konfiguracja.js`. Zalecany rozmiar to około 1500 px na dłuższym boku.

Zdjęcia umieść w folderze `do_galerii_www_1500px/` i uruchom:

```bash
pip install pillow
python3 narzedzia/miniatury.py
```

Skrypt utworzy folder `do_wyslania/` z miniaturami (obie wersje) i plikiem `lista.json`.
Oba foldery ze zdjęciami są wykluczone w `.gitignore`.

**Podpisy (opcjonalnie):** utwórz plik `podpisy.csv` w głównym folderze projektu, po jednej
linii na zdjęcie: numer i podpis rozdzielone średnikiem (`A001;Ojców, lato 1915`).
W Excelu zapisz go jako *CSV UTF-8*. Potem uruchom skrypt ponownie.

## Instalacja

### 1. Supabase

1. Załóż darmowe konto na <https://supabase.com> i utwórz nowy projekt.
2. **SQL Editor → New query**: wklej zawartość `supabase/ustawienia.sql` i uruchom
   przyciskiem **Run**. Powstanie publiczny magazyn `zdjecia`.
3. **Storage → zdjecia**: wgraj pliki tak, żeby powstał taki układ:
   ```
   zdjecia/
   ├── lista.json       (z do_wyslania/)
   ├── pelne/           wszystkie pliki z do_galerii_www_1500px/
   └── miniatury/       wszystkie pliki z do_wyslania/miniatury/
   ```
4. **Project Settings → General**: skopiuj *Project ID* i wpisz adres
   `https://<Project ID>.supabase.co` w `js/konfiguracja.js`.

### 2. GitHub Pages

1. Wyślij repozytorium na GitHuba.
2. W repozytorium wejdź w **Settings → Pages**, ustaw **Deploy from a branch** i wybierz
   **`main` / `(root)`**.
3. Strona będzie dostępna pod `https://<login>.github.io/<repozytorium>/`.

## Uruchamianie lokalne

```bash
python3 -m http.server 8000
```

- <http://localhost:8000> pokazuje zdjęcia z Supabase.
- <http://localhost:8000/?demo> pokazuje zdjęcia z dysku, bez Supabase
  (działa tylko na `localhost`).

## Dodawanie zdjęć

1. Dodaj nowe pary do `do_galerii_www_1500px/`.
2. Uruchom `python3 narzedzia/miniatury.py`.
3. W Supabase wgraj nowe pliki do `pelne/` i `miniatury/` oraz podmień `lista.json`.

## Aktualizacja strony

Przeglądarki przez kilka minut trzymają pliki strony w pamięci. Po każdej zmianie w CSS lub
JS podnieś numer wersji `?v=…` w `index.html` (przy `styl.css` i `aplikacja.js`) oraz w
pierwszej linii `js/aplikacja.js`, żeby odwiedzający od razu dostali nową wersję.

## Ograniczenia darmowego planu Supabase

- 1 GB na pliki i 5 GB transferu miesięcznie.
- Projekt usypia się po 7 dniach bez aktywności. Wybudza się go przyciskiem
  **Restore project** w panelu.
