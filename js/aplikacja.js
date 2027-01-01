import * as K from "./konfiguracja.js?v=3";

const $ = (id) => document.getElementById(id);

// Tryb podglądu lokalnego: http://localhost:8000/?demo
// Czyta zdjęcia z dysku zamiast z Supabase. Działa tylko na localhost.
const DEMO =
  new URLSearchParams(location.search).has("demo") &&
  ["localhost", "127.0.0.1"].includes(location.hostname);

let zdjecia = []; // [{ id: "A001", w: 912, h: 1500, podpis?: "..." }, ...]

// ---------------------------------------------------------------------
// Ekrany
// ---------------------------------------------------------------------
const EKRANY = ["ladowanie", "galeria", "blad"];
function pokaz(nazwa) {
  for (const e of EKRANY) $("ekran-" + e).hidden = e !== nazwa;
}
function blad(tekst) {
  $("tresc-bledu").textContent = tekst;
  pokaz("blad");
}

// ---------------------------------------------------------------------
// Adresy plików: publiczny magazyn Supabase albo (lokalnie) dysk
// ---------------------------------------------------------------------
const MAGAZYN_URL = `${K.SUPABASE_URL}/storage/v1/object/public/${K.MAGAZYN}`;

const adres = DEMO
  ? {
      lista: () => "do_wyslania/lista.json",
      miniatura: (id, kolor) => `do_wyslania/miniatury/${id}${kolor ? "czat" : ""}.jpg`,
      pelne: (id, kolor) => `do_galerii_www_1500px/${id}${kolor ? "czat" : ""}.jpg`,
    }
  : {
      lista: () => `${MAGAZYN_URL}/${K.PLIK_LISTY}`,
      miniatura: (id, kolor) => `${MAGAZYN_URL}/${K.FOLDER_MINIATURY}/${id}${kolor ? "czat" : ""}.jpg`,
      pelne: (id, kolor) => `${MAGAZYN_URL}/${K.FOLDER_PELNE}/${id}${kolor ? "czat" : ""}.jpg`,
    };

// ---------------------------------------------------------------------
// Galeria
// ---------------------------------------------------------------------
function zdjecOdmiana(n) {
  if (n === 1) return "zdjęcie";
  const d = n % 10, s = n % 100;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? "zdjęcia" : "zdjęć";
}

async function wczytajGalerie() {
  pokaz("ladowanie");
  let odp;
  try {
    odp = await fetch(adres.lista(), { cache: "no-cache" });
  } catch {
    throw new Error("Brak połączenia z serwerem zdjęć.");
  }
  if (!odp.ok) throw new Error(`Nie udało się wczytać listy zdjęć (błąd ${odp.status}).`);
  zdjecia = await odp.json();
  if (!zdjecia.length) {
    blad("Lista zdjęć jest pusta.");
    return;
  }

  const grupy = new Map();
  zdjecia.forEach((z, i) => {
    const litera = z.id[0].toUpperCase();
    if (!grupy.has(litera)) grupy.set(litera, []);
    grupy.get(litera).push(i);
  });

  const kontener = $("albumy");
  kontener.replaceChildren();
  for (const [litera, indeksy] of grupy) {
    const karta = document.createElement("section");
    karta.className = "karta";
    const h = document.createElement("h2");
    h.textContent = K.ALBUMY[litera] || `Album ${litera}`;
    const maly = document.createElement("small");
    maly.textContent = `${indeksy.length} ${zdjecOdmiana(indeksy.length)}`;
    h.append(maly);

    const strona = document.createElement("div");
    strona.className = "zdjecia";
    for (const i of indeksy) strona.append(utworzFotke(i));
    karta.append(h, strona);
    kontener.append(karta);
  }
  pokaz("galeria");
}

function utworzFotke(i) {
  const z = zdjecia[i];
  const b = document.createElement("button");
  b.type = "button";
  b.className = "fotka";
  b.setAttribute("aria-label", `Otwórz zdjęcie ${z.podpis || z.id}`);

  const obraz = document.createElement("span");
  obraz.className = "fotka__obraz";
  obraz.style.aspectRatio = `${z.w} / ${z.h}`;

  for (const kolor of [false, true]) {
    const img = document.createElement("img");
    img.className = kolor ? "fotka__kolor" : "fotka__oryginal";
    img.loading = "lazy";
    img.alt = "";
    img.src = adres.miniatura(z.id, kolor);
    obraz.append(img);
  }
  b.append(obraz);

  if (z.podpis) {
    const podpis = document.createElement("span");
    podpis.className = "fotka__podpis";
    podpis.textContent = z.podpis;
    b.append(podpis);
  }
  b.addEventListener("click", () => otworz(i));
  return b;
}

// ---------------------------------------------------------------------
// Podgląd z suwakiem
// ---------------------------------------------------------------------
const podglad = $("podglad");
const por = $("porownanie");
const imgKolor = $("img-kolor");
const imgOryg = $("img-oryginal");
const suwak = $("suwak");
let biezacy = -1;
let token = 0;
let poz = 50;
let ciagniecie = false;

function ustawPoz(p) {
  poz = Math.max(0, Math.min(100, p));
  por.style.setProperty("--poz", poz + "%");
  suwak.setAttribute("aria-valuenow", Math.round(poz));
}

function pozZKursora(x) {
  const r = por.getBoundingClientRect();
  ustawPoz(((x - r.left) / r.width) * 100);
}

por.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  ciagniecie = true;
  por.classList.remove("animuj");
  por.setPointerCapture(e.pointerId);
  pozZKursora(e.clientX);
});
por.addEventListener("pointermove", (e) => ciagniecie && pozZKursora(e.clientX));
const koniec = () => (ciagniecie = false);
por.addEventListener("pointerup", koniec);
por.addEventListener("pointercancel", koniec);

suwak.addEventListener("keydown", (e) => {
  const krok = e.shiftKey ? 1 : 5;
  const mapa = { ArrowLeft: poz - krok, ArrowRight: poz + krok, Home: 0, End: 100 };
  if (e.key in mapa) {
    e.preventDefault();
    e.stopPropagation();
    por.classList.remove("animuj");
    ustawPoz(mapa[e.key]);
  }
});

function dopasujRozmiar() {
  if (!imgKolor.naturalWidth) return;
  const r = imgKolor.naturalWidth / imgKolor.naturalHeight;
  const maly = innerWidth <= 640;
  const maxW = innerWidth - (maly ? 24 : 180);
  const maxH = innerHeight - (maly ? 150 : 136);
  const w = Math.min(maxW, maxH * r);
  por.style.width = Math.round(w) + "px";
  por.style.height = Math.round(w / r) + "px";
}
addEventListener("resize", dopasujRozmiar);

function wczytajObraz(img, src) {
  return new Promise((ok, nie) => {
    img.onload = () => ok();
    img.onerror = () => nie(new Error("nie udało się wczytać zdjęcia"));
    img.src = src;
  });
}

async function pokazZdjecie(i) {
  biezacy = i;
  const moj = ++token;
  const { id, podpis } = zdjecia[i];
  $("podglad-nazwa").textContent = podpis || id;
  $("podglad-licznik").textContent = `${i + 1} / ${zdjecia.length}`;
  $("podglad-poprzednie").disabled = i === 0;
  $("podglad-nastepne").disabled = i === zdjecia.length - 1;

  por.classList.add("wczytywanie");
  por.classList.remove("animuj");
  try {
    await Promise.all([
      wczytajObraz(imgKolor, adres.pelne(id, true)),
      wczytajObraz(imgOryg, adres.pelne(id, false)),
    ]);
    if (moj !== token) return;
  } catch (e) {
    if (moj === token) {
      por.classList.remove("wczytywanie");
      $("podglad-nazwa").textContent = `${podpis || id} – ${e.message}`;
    }
    return;
  }
  dopasujRozmiar();
  // Płynne odsłonięcie koloru: start od samego oryginału, przejazd do połowy
  ustawPoz(100);
  por.classList.remove("wczytywanie");
  void por.offsetWidth;
  por.classList.add("animuj");
  ustawPoz(50);
  setTimeout(() => moj === token && por.classList.remove("animuj"), 950);

  // Dociągnij sąsiednie zdjęcia w tle
  for (const j of [i + 1, i - 1]) {
    if (j < 0 || j >= zdjecia.length) continue;
    new Image().src = adres.pelne(zdjecia[j].id, true);
    new Image().src = adres.pelne(zdjecia[j].id, false);
  }
}

function otworz(i) {
  if (podglad.hidden) {
    history.pushState({ podglad: true }, "");
    podglad.hidden = false;
    document.body.style.overflow = "hidden";
  }
  pokazZdjecie(i);
  podglad.focus({ preventScroll: true });
}
function ukryj() {
  token++;
  podglad.hidden = true;
  document.body.style.overflow = "";
  imgKolor.removeAttribute("src");
  imgOryg.removeAttribute("src");
  document.querySelectorAll(".fotka")[biezacy]?.focus({ preventScroll: true });
}
function zamknij() {
  if (history.state?.podglad) history.back();
  else ukryj();
}
addEventListener("popstate", () => !podglad.hidden && ukryj());

$("podglad-zamknij").addEventListener("click", zamknij);
$("podglad-poprzednie").addEventListener("click", () => biezacy > 0 && pokazZdjecie(biezacy - 1));
$("podglad-nastepne").addEventListener("click", () => biezacy < zdjecia.length - 1 && pokazZdjecie(biezacy + 1));
podglad.addEventListener("click", (e) => e.target === podglad && zamknij());

document.addEventListener("keydown", (e) => {
  if (podglad.hidden) return;
  if (e.key === "Escape") zamknij();
  else if (e.key === "ArrowLeft" && biezacy > 0) pokazZdjecie(biezacy - 1);
  else if (e.key === "ArrowRight" && biezacy < zdjecia.length - 1) pokazZdjecie(biezacy + 1);
});

// ---------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------
wczytajGalerie()
  .then(() => {
    const n = DEMO && new URLSearchParams(location.search).get("otworz");
    if (n) otworz(+n);
  })
  .catch((e) => {
    console.error(e);
    blad(e.message || String(e));
  });
