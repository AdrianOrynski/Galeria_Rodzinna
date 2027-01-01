"""
Przygotowuje pliki do wgrania do Supabase.

Czyta pary  XXX.jpg (oryginał cz-b)  +  XXXczat.jpg (pokolorowane)
z folderu do_galerii_www_1500px/ i zapisuje w do_wyslania/:
  miniatury/XXX.jpg       – mała wersja oryginału
  miniatury/XXXczat.jpg   – mała wersja pokolorowana
  lista.json              – lista zdjęć z proporcjami i podpisami

Podpisy (opcjonalnie): plik podpisy.csv w głównym folderze projektu,
po jednej linii:  A001;Ojców, lato 1915
(można go zrobić w Excelu: Zapisz jako → CSV UTF-8, średnik jako separator)

Uruchomienie (z głównego folderu projektu):
    python3 narzedzia/miniatury.py
Wymaga biblioteki Pillow:  pip install pillow
"""
import csv
import json
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
ZRODLO = ROOT / "do_galerii_www_1500px"
WYJSCIE = ROOT / "do_wyslania"
CEL = WYJSCIE / "miniatury"
PODPISY = ROOT / "podpisy.csv"
ROZMIAR = 600  # dłuższy bok miniatury w pikselach


def wczytaj_podpisy() -> dict:
    if not PODPISY.exists():
        return {}
    for kodowanie in ("utf-8-sig", "cp1250"):
        try:
            tekst = PODPISY.read_text(encoding=kodowanie)
            break
        except UnicodeDecodeError:
            continue
    podpisy = {}
    for wiersz in csv.reader(tekst.splitlines(), delimiter=";"):
        if len(wiersz) >= 2 and wiersz[0].strip():
            podpisy[wiersz[0].strip()] = wiersz[1].strip()
    return podpisy


def miniatura(zrodlo: Path, cel: Path) -> tuple[int, int]:
    with Image.open(zrodlo) as im:
        im = ImageOps.exif_transpose(im)
        rozmiar = im.size
        if not cel.exists() or cel.stat().st_mtime < zrodlo.stat().st_mtime:
            im = im.convert("RGB")
            im.thumbnail((ROZMIAR, ROZMIAR), Image.LANCZOS)
            im.save(cel, "JPEG", quality=80, optimize=True, progressive=True)
        return rozmiar


def main() -> int:
    if not ZRODLO.is_dir():
        print(f"Brak folderu {ZRODLO}")
        return 1
    CEL.mkdir(parents=True, exist_ok=True)
    podpisy = wczytaj_podpisy()

    lista, bez_pary = [], []
    for plik in sorted(ZRODLO.glob("*.jpg")):
        if plik.stem.endswith("czat"):
            if not plik.with_name(plik.stem[:-4] + ".jpg").exists():
                bez_pary.append(plik.name)
            continue
        kolor = plik.with_name(plik.stem + "czat.jpg")
        if not kolor.exists():
            bez_pary.append(plik.name)
            continue
        miniatura(plik, CEL / plik.name)
        w, h = miniatura(kolor, CEL / kolor.name)
        wpis = {"id": plik.stem, "w": w, "h": h}
        if plik.stem in podpisy:
            wpis["podpis"] = podpisy[plik.stem]
        lista.append(wpis)

    (WYJSCIE / "lista.json").write_text(
        json.dumps(lista, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    print(f"Gotowe: {len(lista)} par ({len(podpisy)} podpisów).")
    print(f"Do wgrania: {CEL} oraz {WYJSCIE / 'lista.json'}")
    if bez_pary:
        print("Pliki bez pary (pominięte):", ", ".join(sorted(bez_pary)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
