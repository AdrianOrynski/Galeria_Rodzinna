import * as K from "./konfiguracja.js";

const $ = (id) => document.getElementById(id);

// Tryb podglądu lokalnego: http://localhost:8000/?demo
// Czyta zdjęcia z dysku, bez Supabase. Na GitHub Pages nie działa (i nie ma działać).
const DEMO =
  new URLSearchParams(location.search).has("demo") &&
  ["localhost", "127.0.0.1"].includes(location.hostname);

let sb = null;          // klient Supabase
let zdjecia = [];       // [{ id: "A001", w: 912, h: 1500, podpis?: "..." }, ...]
const cacheUrl = new Map(); // id -> { oryginal, kolor, kiedy }

// ---------------------------------------------------------------------
// Ekrany
// ---------------------------------------------------------------------
const EKRANY = ["ladowanie", "logowanie", "oczekiwanie", "galeria", "blad"];
function pokaz(nazwa) {
  for (const e of EKRANY) $("ekran-" + e).hidden = e !== nazwa;
}
function blad(tekst) {
  $("tresc-bledu").textContent = tekst;
  pokaz("blad");
}

// ---------------------------------------------------------------------
// Źródło zdjęć: Supabase albo (lokalnie) dysk
// ---------------------------------------------------------------------
const zrodlo = DEMO
  ? {
      async lista() {
        const r = await fetch("do_wyslania/lista.json");
        if (!r.ok) throw new Error("Brak do_wyslania/lista.json – uruchom narzedzia/miniatury.py");
        return r.json();
      },
      async miniatury(ids) {
        return new Map(ids.map((id) => [id, {
          oryginal: `do_wyslania/miniatury/${id}.jpg`,
          kolor: `do_wyslania/miniatury/${id}czat.jpg`,
        }]));
      },
      async para(id) {
        return {
          oryginal: `do_galerii_www_1500px/${id}.jpg`,
          kolor: `do_galerii_www_1500px/${id}czat.jpg`,
        };
      },
    }
  : {
      async lista() {
        const { data, error } = await sb.storage.from(K.MAGAZYN).download(K.PLIK_LISTY);
        if (error) throw new Error(`Nie udało się wczytać pliku „${K.PLIK_LISTY}” z magazynu „${K.MAGAZYN}”.`);
        return JSON.parse(await data.text());
      },
      async miniatury(ids) {
        const sciezki = ids.flatMap((id) => [`${K.FOLDER_MINIATURY}/${id}.jpg`, `${K.FOLDER_MINIATURY}/${id}czat.jpg`]);
        const { data, error } = await sb.storage.from(K.MAGAZYN).createSignedUrls(sciezki, 6 * 3600);
        if (error) throw error;
        return new Map(ids.map((id, i) => [id, { oryginal: data[2 * i].signedUrl, kolor: data[2 * i + 1].signedUrl }]));
      },
      async para(id) {
        const { data, error } = await sb.storage
          .from(K.MAGAZYN)
          .createSignedUrls([`${K.FOLDER_PELNE}/${id}.jpg`, `${K.FOLDER_PELNE}/${id}czat.jpg`], 3600);
        if (error) throw error;
        if (data.some((d) => d.error)) throw new Error(`Brak pliku ${id}.jpg lub ${id}czat.jpg w folderze „${K.FOLDER_PELNE}”`);
        return { oryginal: data[0].signedUrl, kolor: data[1].signedUrl };
      },
    };

async function urlPary(id) {
  const c = cacheUrl.get(id);
  if (c && Date.now() - c.kiedy < 45 * 60 * 1000) return c;
  const p = { ...(await zrodlo.para(id)), kiedy: Date.now() };
  cacheUrl.set(id, p);
  return p;
}

// ---------------------------------------------------------------------
// Logowanie
// ---------------------------------------------------------------------
function tlumaczBlad(e) {
  const m = (e?.message || String(e)).toLowerCase();
  if (m.includes("rate limit")) return "Wysłano już zbyt wiele e-maili. Spróbuj ponownie za jakiś czas.";
  if (m.includes("not authorized") || m.includes("not allowed"))
    return "Serwer poczty nie może jeszcze wysyłać na ten adres (patrz README, krok „Własny serwer poczty”).";
  if (m.includes("invalid") && m.includes("email")) return "Nieprawidłowy adres e-mail.";
  if (m.includes("failed to fetch")) return "Brak połączenia z serwerem.";
  return e?.message || String(e);
}

function ustawLogowanie() {
  const form = $("formularz-logowania");
  const kom = $("komunikat-logowania");
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const email = $("email").value.trim().toLowerCase();
    const btn = $("wyslij-link");
    btn.disabled = true;
    kom.className = "komunikat";
    kom.textContent = "Wysyłanie…";
    const { error } = await sb.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.origin + location.pathname },
    });
    btn.disabled = false;
    if (error) {
      kom.className = "komunikat blad";
      kom.textContent = tlumaczBlad(error);
    } else {
      kom.className = "komunikat ok";
      kom.textContent = `Gotowe! Sprawdź skrzynkę ${email} (także folder Spam) i kliknij link.`;
    }
  });

  // Błąd przekazany w linku (np. link wygasł)
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get("error_description")) {
    kom.className = "komunikat blad";
    kom.textContent =
      hash.get("error_code") === "otp_expired"
        ? "Link wygasł lub został już użyty. Wyślij nowy."
        : hash.get("error_description");
    history.replaceState(null, "", location.pathname + location.search);
  }
}

async function sprawdzDostep(session) {
  const email = session.user.email.toLowerCase();
  $("konto").hidden = false;
  $("konto-email").textContent = email;

  const { data, error } = await sb.from("dostep").select("zatwierdzony").eq("email", email).maybeSingle();
  if (error) throw error;

  if (data?.zatwierdzony) return true;

  if (!data) {
    // Pierwsze logowanie: zapisz prośbę o dostęp
    const { error: e2 } = await sb.from("dostep").insert({ email });
    if (e2 && e2.code !== "23505") throw e2; // 23505 = już istnieje
  }
  $("oczekiwanie-email").textContent = email;
  pokaz("oczekiwanie");
  return false;
}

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
  zdjecia = await zrodlo.lista();
  if (!zdjecia.length) {
    blad("Lista zdjęć jest pusta.");
    return;
  }
  const urle = await zrodlo.miniatury(zdjecia.map((z) => z.id));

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
    for (const i of indeksy) strona.append(utworzFotke(i, urle.get(zdjecia[i].id)));
    karta.append(h, strona);
    kontener.append(karta);
  }
  pokaz("galeria");
}

function utworzFotke(i, url) {
  const z = zdjecia[i];
  const b = document.createElement("button");
  b.type = "button";
  b.className = "fotka";
  b.setAttribute("aria-label", `Otwórz zdjęcie ${z.podpis || z.id}`);

  const obraz = document.createElement("span");
  obraz.className = "fotka__obraz";
  obraz.style.aspectRatio = `${z.w} / ${z.h}`;

  const oryg = document.createElement("img");
  oryg.className = "fotka__oryginal";
  oryg.loading = "lazy";
  oryg.alt = "";
  oryg.src = url.oryginal;

  const kolor = document.createElement("img");
  kolor.className = "fotka__kolor";
  kolor.loading = "lazy";
  kolor.alt = "";
  kolor.src = url.kolor;

  obraz.append(oryg, kolor);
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
  por.querySelector(".metka--lewo").style.opacity = poz < 18 ? 0 : 1;
  por.querySelector(".metka--prawo").style.opacity = poz > 82 ? 0 : 1;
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
    img.onerror = () => nie(new Error("Nie udało się wczytać zdjęcia"));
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
    const u = await urlPary(id);
    if (moj !== token) return;
    await Promise.all([wczytajObraz(imgKolor, u.kolor), wczytajObraz(imgOryg, u.oryginal)]);
    if (moj !== token) return;
  } catch (e) {
    if (moj === token) {
      por.classList.remove("wczytywanie");
      $("podglad-nazwa").textContent = `${podpis || id} – ${tlumaczBlad(e)}`;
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
    urlPary(zdjecia[j].id).then((p) => { new Image().src = p.kolor; new Image().src = p.oryginal; }).catch(() => {});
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
async function start() {
  if (DEMO) {
    await wczytajGalerie();
    const n = new URLSearchParams(location.search).get("otworz");
    if (n) otworz(+n);
    return;
  }
  if (K.SUPABASE_URL.includes("TWOJ-PROJEKT")) {
    blad("Strona nie jest jeszcze połączona z Supabase. Uzupełnij plik js/konfiguracja.js.");
    return;
  }
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  sb = createClient(K.SUPABASE_URL, K.SUPABASE_KLUCZ);

  ustawLogowanie();
  $("wyloguj").addEventListener("click", async () => {
    await sb.auth.signOut();
    location.reload();
  });
  $("sprawdz-ponownie").addEventListener("click", () => location.reload());

  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    pokaz("logowanie");
    return;
  }
  if (await sprawdzDostep(session)) await wczytajGalerie();
}

start().catch((e) => {
  console.error(e);
  blad(tlumaczBlad(e));
});
