# Galeria Rodzinna

Prywatna galeria starych fotografii w stylu albumu rodzinnego. Obok każdego czarno-białego
oryginału leży jego pokolorowana wersja, a suwak pozwala płynnie porównać jedno z drugim.

Strona jest statyczna i działa na **GitHub Pages**. Zdjęcia są przechowywane w prywatnym
magazynie **Supabase**, więc **nie ma ich w repozytorium**, a oglądać je mogą tylko osoby
zatwierdzone przez administratora.

## Możliwości

- **Wygląd albumu:** skórzana okładka, kartki z postarzanego papieru, odbitki w papierowych
  narożnikach i odręczne podpisy.
- **Miniatury:** czarno-białe, po najechaniu myszką płynnie nabierają koloru.
- **Porównanie suwakiem:** przeciąganie myszką lub palcem, obsługa klawiatury, przejście do
  poprzedniego i następnego zdjęcia.
- **Komentarze:** zalogowani mogą pod każdym zdjęciem dopisać, kogo rozpoznają albo gdzie je
  zrobiono, i usuwać swoje wpisy.
- **Logowanie bez hasła:** link przychodzi e-mailem (magic link).
- **Kontrola dostępu:** nowa osoba po pierwszym logowaniu trafia na listę oczekujących,
  a administrator zatwierdza ją jednym kliknięciem.
- **Albumy i podpisy:** albumy tworzą się według pierwszej litery nazwy pliku, podpisy pod
  zdjęciami są opcjonalne.
- **Różne ekrany:** strona działa na komputerze i na telefonie.
- **Bez kompilacji:** czysty HTML, CSS i JavaScript, bez npm i bez budowania.

## Jak to działa

```
 Przeglądarka ──► GitHub Pages          (index.html, css, js – publiczne)
      │
      └────────► Supabase
                   ├─ Auth              logowanie linkiem z e-maila
                   ├─ Tabela dostep     kto jest zatwierdzony
                   ├─ Tabela komentarze komentarze pod zdjęciami
                   └─ Storage zdjecia   prywatny magazyn zdjęć
                                        (czytać może tylko zatwierdzony użytkownik;
                                         strona dostaje tymczasowe, podpisane linki)
```

Klucz `anon` / `publishable` w `js/konfiguracja.js` jest **publiczny z założenia**.
Dostępu do zdjęć pilnują reguły bezpieczeństwa (Row Level Security) z pliku
`supabase/ustawienia.sql`, a nie tajność klucza.

## Struktura projektu

```
index.html               strona
css/styl.css             wygląd
js/aplikacja.js          logowanie, galeria, suwak
js/konfiguracja.js       adres i klucz Supabase, nazwy albumów
supabase/ustawienia.sql  magazyn, tabela dostępu i reguły bezpieczeństwa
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
2. **SQL Editor → New query**: wklej zawartość `supabase/ustawienia.sql`, a w ostatnim
   poleceniu podmień `TWOJ_EMAIL@example.com` na adres administratora. Uruchom przyciskiem **Run**.
   *Podmień adres tylko w edytorze, nie zapisuj go w pliku w repozytorium.*
3. **Storage → zdjecia**: wgraj pliki tak, żeby powstał taki układ:
   ```
   zdjecia/
   ├── lista.json       (z do_wyslania/)
   ├── pelne/           wszystkie pliki z do_galerii_www_1500px/
   └── miniatury/       wszystkie pliki z do_wyslania/miniatury/
   ```
4. **Project Settings → API Keys**: skopiuj *Project URL* i klucz *anon / publishable*
   do `js/konfiguracja.js`. Nigdy nie używaj klucza `service_role` / `secret`.

### 2. GitHub Pages

1. Wyślij repozytorium na GitHuba.
2. W repozytorium wejdź w **Settings → Pages**, ustaw **Deploy from a branch** i wybierz
   **`main` / `(root)`**.
3. Strona będzie dostępna pod `https://<login>.github.io/<repozytorium>/`.

### 3. Adresy logowania

W Supabase wejdź w **Authentication → URL Configuration**:
- **Site URL**: adres strony z GitHub Pages
- **Redirect URLs**: ten sam adres oraz `http://localhost:8000/` (do testów lokalnych)

### 4. Poczta

Wbudowana poczta Supabase wysyła linki tylko do członków projektu i z niskim limitem.
Żeby linki docierały do innych osób, skonfiguruj własny serwer SMTP
(**Authentication → Emails → SMTP Settings**), na przykład:

| Usługa | Host | Port | Hasło |
|--------|------|------|-------|
| Gmail  | `smtp.gmail.com` | 465 | [hasło aplikacji](https://myaccount.google.com/apppasswords) (wymaga weryfikacji dwuetapowej) |

W **Authentication → Emails → Templates** możesz przetłumaczyć treść e-maila z linkiem.

## Zarządzanie dostępem

Po pierwszym logowaniu adres użytkownika pojawia się w tabeli `dostep` z
`zatwierdzony = false`, a użytkownik widzi komunikat o oczekującej prośbie.

- **Przyznanie dostępu:** Supabase → **Table Editor → dostep**, zaznacz `zatwierdzony`.
- **Odebranie dostępu:** odznacz `zatwierdzony` albo usuń wiersz.
- **Usunięcie dowolnego komentarza:** **Table Editor → komentarze**, zaznacz wiersz i usuń.

## Uruchamianie lokalne

```bash
python3 -m http.server 8000
```

- <http://localhost:8000> to pełna wersja z logowaniem przez Supabase.
- <http://localhost:8000/?demo> to podgląd bez Supabase, na zdjęciach z dysku
  (działa tylko na `localhost`).

## Dodawanie zdjęć

1. Dodaj nowe pary do `do_galerii_www_1500px/`.
2. Uruchom `python3 narzedzia/miniatury.py`.
3. W Supabase wgraj nowe pliki do `pelne/` i `miniatury/` oraz podmień `lista.json`.

## Ograniczenia darmowego planu Supabase

- 1 GB na pliki i 5 GB transferu miesięcznie.
- Projekt usypia się po 7 dniach bez aktywności. Wybudza się go przyciskiem
  **Restore project** w panelu.

## Plany

- Powiadomienie e-mailem administratora o nowej prośbie o dostęp.
