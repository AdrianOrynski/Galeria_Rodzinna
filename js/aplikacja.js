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
let mojEmail = "";          // adres zalogowanej osoby
const liczbaKom = new Map(); // id zdjęcia -> liczba komentarzy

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

// ---------------------------------------------------------------------
// Komentarze: Supabase albo (lokalnie) pamięć przeglądarki
// ---------------------------------------------------------------------
const POLA_KOM = "id, zdjecie, autor, tresc, utworzono, email";
const komentarzeApi = DEMO
  ? {
      _wszystkie() { return JSON.parse(localStorage.getItem("demo-komentarze") || "[]"); },
      _zapisz(k) { localStorage.setItem("demo-komentarze", JSON.stringify(k)); },
      async wszystkieId() { return this._wszystkie().map((k) => k.zdjecie); },
      async lista(id) { return this._wszystkie().filter((k) => k.zdjecie === id); },
      async dodaj(id, autor, tresc) {
        const k = { id: Date.now(), zdjecie: id, autor, tresc, utworzono: new Date().toISOString(), email: mojEmail };
        this._zapisz([...this._wszystkie(), k]);
        return k;
      },
      async usun(kid) { this._zapisz(this._wszystkie().filter((k) => k.id !== kid)); },
    }
  : {
      async wszystkieId() {
        const { data, error } = await sb.from("komentarze").select("zdjecie").limit(10000);
        if (error) throw error;
        return data.map((k) => k.zdjecie);
      },
      async lista(id) {
        const { data, error } = await sb.from("komentarze").select(POLA_KOM).eq("zdjecie", id).order("utworzono");
        if (error) throw error;
        return data;
      },
      async dodaj(id, autor, tresc) {
        const { data, error } = await sb.from("komentarze").insert({ zdjecie: id, autor, tresc }).select(POLA_KOM).single();
        if (error) throw error;
        return data;
      },
      async usun(kid) {
        const { error } = await sb.from("komentarze").delete().eq("id", kid);
        if (error) throw error;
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
  mojEmail = email;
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
  try {
    liczbaKom.clear();
    for (const id of await komentarzeApi.wszystkieId()) liczbaKom.set(id, (liczbaKom.get(id) || 0) + 1);
  } catch (e) {
    console.warn("Komentarze niedostępne:", e); // np. tabela jeszcze nie istnieje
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
  const kom = document.createElement("span");
  kom.className = "fotka__komentarze";
  kom.dataset.id = z.id;
  b.append(kom);
  odswiezLicznik(z.id, kom);

  b.addEventListener("click", () => otworz(i));
  return b;
}

function komentarzyOdmiana(n) {
  if (n === 1) return "komentarz";
  const d = n % 10, s = n % 100;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? "komentarze" : "komentarzy";
}

function odswiezLicznik(id, el = document.querySelector(`.fotka__komentarze[data-id="${CSS.escape(id)}"]`)) {
  if (!el) return;
  const n = liczbaKom.get(id) || 0;
  el.textContent = n ? `✎ ${n} ${komentarzyOdmiana(n)}` : "";
  el.hidden = !n;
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
  const waski = innerWidth <= 1000; // komentarze pod zdjęciem zamiast z boku
  const maxW = innerWidth - (waski ? 24 : 180 + 380);
  const maxH = innerHeight - (waski ? 190 : 136);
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
  pokazKomentarze(id, moj);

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
  if (e.target.closest?.("input, textarea")) {
    if (e.key === "Escape") e.target.blur();
    return; // podczas pisania strzałki przesuwają kursor w tekście
  }
  if (e.key === "Escape") zamknij();
  else if (e.key === "ArrowLeft" && biezacy > 0) pokazZdjecie(biezacy - 1);
  else if (e.key === "ArrowRight" && biezacy < zdjecia.length - 1) pokazZdjecie(biezacy + 1);
});

// ---------------------------------------------------------------------
// Panel komentarzy
// ---------------------------------------------------------------------
const listaKom = $("lista-komentarzy");
const formKom = $("formularz-komentarza");
const poleAutor = $("komentarz-autor");
const poleTresc = $("komentarz-tresc");
const komKom = $("komunikat-komentarza");
const formatDaty = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

poleAutor.value = localStorage.getItem("galeria-autor") || "";

function elementKomentarza(k) {
  const li = document.createElement("li");
  li.className = "wpis";
  const tresc = document.createElement("p");
  tresc.className = "wpis__tresc";
  tresc.textContent = k.tresc;
  const stopka = document.createElement("div");
  stopka.className = "wpis__stopka";
  const kto = document.createElement("span");
  kto.className = "wpis__autor";
  kto.textContent = `– ${k.autor}`;
  const kiedy = document.createElement("time");
  kiedy.dateTime = k.utworzono;
  kiedy.textContent = formatDaty.format(new Date(k.utworzono));
  stopka.append(kto, kiedy);
  if (k.email && k.email === mojEmail) {
    const usun = document.createElement("button");
    usun.type = "button";
    usun.className = "link wpis__usun";
    usun.textContent = "usuń";
    usun.addEventListener("click", async () => {
      if (!confirm("Usunąć ten komentarz?")) return;
      try {
        await komentarzeApi.usun(k.id);
        li.remove();
        liczbaKom.set(k.zdjecie, Math.max(0, (liczbaKom.get(k.zdjecie) || 1) - 1));
        odswiezLicznik(k.zdjecie);
        pokazPustoJesliTrzeba();
      } catch (e) {
        alert("Nie udało się usunąć: " + tlumaczBlad(e));
      }
    });
    stopka.append(usun);
  }
  li.append(tresc, stopka);
  return li;
}

function pokazPustoJesliTrzeba() {
  $("komentarze-pusto").hidden = listaKom.children.length > 0;
}

async function pokazKomentarze(id, moj) {
  listaKom.replaceChildren();
  $("komentarze-pusto").hidden = true;
  komKom.textContent = "Wczytywanie…";
  komKom.className = "komunikat";
  try {
    const lista = await komentarzeApi.lista(id);
    if (moj !== token) return;
    listaKom.append(...lista.map(elementKomentarza));
    liczbaKom.set(id, lista.length);
    odswiezLicznik(id);
    komKom.textContent = "";
    pokazPustoJesliTrzeba();
  } catch (e) {
    if (moj !== token) return;
    komKom.className = "komunikat blad";
    komKom.textContent = "Nie udało się wczytać komentarzy: " + tlumaczBlad(e);
  }
}

formKom.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const id = zdjecia[biezacy]?.id;
  const autor = poleAutor.value.trim();
  const tresc = poleTresc.value.trim();
  if (!id || !autor || !tresc) return;
  const btn = formKom.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    const k = await komentarzeApi.dodaj(id, autor, tresc);
    localStorage.setItem("galeria-autor", autor);
    if (zdjecia[biezacy]?.id === id) {
      listaKom.append(elementKomentarza(k));
      listaKom.lastElementChild.scrollIntoView({ block: "nearest", behavior: "smooth" });
      pokazPustoJesliTrzeba();
    }
    liczbaKom.set(id, (liczbaKom.get(id) || 0) + 1);
    odswiezLicznik(id);
    poleTresc.value = "";
    komKom.textContent = "";
  } catch (e) {
    komKom.className = "komunikat blad";
    komKom.textContent = "Nie udało się dodać komentarza: " + tlumaczBlad(e);
  } finally {
    btn.disabled = false;
  }
});

// ---------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------
async function start() {
  if (DEMO) {
    mojEmail = "ty@demo";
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
