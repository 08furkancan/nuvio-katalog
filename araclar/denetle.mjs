// Yayın klasörünü ya da yayındaki siteyi denetler: node araclar/denetle.mjs <kok>
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { KART_KATALOGU, SERI_KATALOGU, SERI_TURU } from "../src/yayin.mjs";

const CINEMETA = "https://v3-cinemeta.strem.io/meta";
const CINEMETA_SINIRI = 8;
const SERI_SINIRI = 8;
const ZAMAN_ASIMI = 20_000;
const AZ_ICERIK = 20;
const ORNEK_SAYISI = 5;

const uzakMi = (kok) => /^https?:\/\//i.test(kok);

function okuyucu(kok, getir) {
  const adres = uzakMi(kok) ? kok.replace(/\/+$/, "") : null;
  return async (yol) => {
    if (!adres) return JSON.parse(await readFile(join(kok, yol), "utf8"));
    const yanit = await getir(`${adres}/${yol}`, { signal: AbortSignal.timeout(ZAMAN_ASIMI) });
    if (!yanit.ok) throw new Error(`HTTP ${yanit.status}`);
    return yanit.json();
  };
}

const sorun = (hata) =>
  hata instanceof SyntaxError ? "bozuk içerik" : hata.code === "ENOENT" ? "dosya yok" : hata.message;

const dolu = (deger) => typeof deger === "string" && deger.trim() !== "";

const puanGecerli = (deger) =>
  typeof deger === "string" && /^\d{1,2}\.\d$/.test(deger) && Number(deger) > 0 && Number(deger) <= 10;

function rastgele(liste, adet) {
  const kalan = [...liste];
  return Array.from({ length: Math.min(adet, kalan.length) },
    () => kalan.splice(Math.floor(Math.random() * kalan.length), 1)[0]);
}

const zorunluTur = (katalog) => katalog?.extra?.some((e) => e.name === "genre" && e.isRequired) ? SERI_TURU : null;

const secenekler = (katalog) =>
  katalog?.extra?.find((e) => e.name === "genre" && !e.isRequired)?.options ?? [];

// Satırı boş sayfaya kadar gezer (zorunlu türlü katalog tek sayfadır); öğe hatalarını ekler, kimlikleri döndürür.
// secenek: satırın sıralama sekmesi, adreste kullanılacağı biçimde.
// tek: adres tek sayfadır (seri kartı).
async function satirDenetle(oku, katalog, ad, hatalar, secenek, tek = false) {
  const { type, id } = katalog;
  const tur = tek ? null : zorunluTur(katalog);
  const kimlikler = new Set();
  const yinelenen = new Set();
  let sayi = 0;
  const ek = secenek ? `genre=${secenek}&` : "";
  const ilkTur = tur ?? secenek;
  let yol = ilkTur ? `catalog/${type}/${id}/genre=${ilkTur}.json` : `catalog/${type}/${id}.json`;
  for (;;) {
    let metas;
    try {
      metas = (await oku(yol))?.metas;
      if (!Array.isArray(metas)) throw new Error("bozuk içerik");
    } catch (hata) {
      hatalar.push(`${ad}: ${yol}: ${sorun(hata)}`);
      return { sayi, kimlikler, tam: false };
    }
    if (!metas.length) return { sayi, kimlikler, tam: true };

    for (const meta of metas) {
      sayi++;
      if (!meta || typeof meta !== "object") {
        hatalar.push(`${ad}: ${sayi}. sırada bozuk öğe`);
        continue;
      }
      const kim = dolu(meta.id) ? meta.id : `${sayi}. sıradaki öğe`;
      if (meta.type !== type) hatalar.push(`${ad}: ${kim}: yanlış tür (${meta.type})`);
      if (Object.hasOwn(meta, "imdbRating") && !puanGecerli(meta.imdbRating)) {
        hatalar.push(`${ad}: ${kim}: imdbRating biçimi bozuk (${meta.imdbRating})`);
      }
      if (!dolu(meta.name)) hatalar.push(`${ad}: ${kim}: adı boş`);
      if (!dolu(meta.id)) hatalar.push(`${ad}: ${kim}: kimliği boş`);
      else if (!kimlikler.has(meta.id)) kimlikler.add(meta.id);
      else if (!yinelenen.has(meta.id)) {
        yinelenen.add(meta.id);
        hatalar.push(`${ad}: ${kim}: yinelenen kimlik`);
      }
    }
    if (tur || tek) return { sayi, kimlikler, tam: true };
    yol = `catalog/${type}/${id}/${ek}skip=${sayi}.json`;
  }
}

// Tek seri kataloğunun adresleri koleksiyon metnindeki kartlardan gelir; kimlikleri döndürür.
async function serileriDenetle(oku, katalog, ad, hatalar) {
  const kimlikler = new Set();
  let nolar;
  try {
    nolar = [...new Set((await oku("koleksiyonlar.json"))
      .flatMap((k) => k.folders).flatMap((f) => f.sources)
      .filter((s) => s.catalogId === SERI_KATALOGU).map((s) => s.genre))];
    if (!nolar.length) throw new Error("seri kartı yok");
  } catch (hata) {
    hatalar.push(`${ad}: koleksiyonlar.json: ${sorun(hata)}`);
    return kimlikler;
  }
  // Sabit sayıda işçi aynı listeden çeker.
  const kalan = nolar.values();
  const isci = async () => {
    for (const no of kalan) {
      const kart = `${ad} kart ${no}`;
      const sonuc = await satirDenetle(oku, katalog, kart, hatalar, no, true);
      if (sonuc.tam && !sonuc.sayi) hatalar.push(`${kart}: boş liste`);
      for (const kimlik of sonuc.kimlikler) kimlikler.add(kimlik);
    }
  };
  await Promise.all(Array.from({ length: SERI_SINIRI }, isci));
  return kimlikler;
}

// Kart listelerinin adresleri koleksiyon metninden gelir; tür -> görülen kimlikler.
async function kartlariDenetle(oku, turler, hatalar, kodla) {
  const kimlikler = new Map(turler.map((type) => [type, new Set()]));
  let kaynaklar;
  try {
    kaynaklar = (await oku("koleksiyonlar.json"))
      .flatMap((k) => k.folders).flatMap((f) => f.sources)
      .filter((s) => s.catalogId === KART_KATALOGU);
    if (turler.length && !kaynaklar.length) throw new Error("kart kaynağı yok");
  } catch (hata) {
    // Manifestte kart yoksa metnin okunamaması kartlarla ilgili değildir.
    if (turler.length) hatalar.push(`${KART_KATALOGU}: koleksiyonlar.json: ${sorun(hata)}`);
    return kimlikler;
  }
  // Sabit sayıda işçi aynı listeden çeker.
  const kalan = kaynaklar.values();
  const isci = async () => {
    for (const { type, genre } of kalan) {
      const ad = `Kart ${genre} (${type})`;
      if (!kimlikler.has(type)) {
        hatalar.push(`${ad}: manifestte katalog yok`);
        continue;
      }
      const sonuc = await satirDenetle(oku, { type, id: KART_KATALOGU }, ad, hatalar, kodla(genre));
      if (sonuc.tam && !sonuc.sayi) hatalar.push(`${ad}: boş liste`);
      for (const kimlik of sonuc.kimlikler) kimlikler.get(type).add(kimlik);
    }
  };
  await Promise.all(Array.from({ length: SERI_SINIRI }, isci));
  return kimlikler;
}

async function cinemetaDenetle(ornekler, getir, uyarilar) {
  // Sabit sayıda işçi aynı listeden çeker.
  const kalan = ornekler.entries();
  const isci = async () => {
    for (const [yol, ad] of kalan) {
      try {
        const yanit = await getir(`${CINEMETA}/${yol}.json`, { signal: AbortSignal.timeout(ZAMAN_ASIMI) });
        if (!yanit.ok && yanit.status !== 404) throw new Error(`HTTP ${yanit.status}`);
        if (yanit.status === 404 || !(await yanit.json())?.meta?.id) {
          uyarilar.push(`${ad}: ${yol}: Cinemeta'da bulunamadı`);
        }
      } catch (hata) {
        uyarilar.push(`${ad}: ${yol}: Cinemeta'ya ulaşılamadı (${sorun(hata)})`);
      }
    }
  };
  await Promise.all(Array.from({ length: CINEMETA_SINIRI }, isci));
}

export async function denetle({ kok, getir }) {
  const hatalar = [];
  const uyarilar = [];
  const oku = okuyucu(kok, getir);
  // Diskte ad olduğu gibidir, adreste kodlanır.
  const kodla = uzakMi(kok) ? encodeURIComponent : String;

  let kataloglar;
  try {
    kataloglar = (await oku("manifest.json"))?.catalogs;
    if (!Array.isArray(kataloglar) || !kataloglar.length) throw new Error("katalog listesi yok");
  } catch (hata) {
    hatalar.push(`manifest.json: ${sorun(hata)}`);
    return { hatalar, uyarilar };
  }

  const ornekler = new Map();
  const ornekle = (type, kimlikler, ad) => {
    const ttler = [...kimlikler].filter((k) => /^tt\d+$/.test(k));
    for (const tt of rastgele(ttler, ORNEK_SAYISI)) ornekler.set(`${type}/${tt}`, ad);
  };
  const kartTurleri = kataloglar.filter((k) => k?.id === KART_KATALOGU).map((k) => k.type);
  for (const [type, kimlikler] of await kartlariDenetle(oku, kartTurleri, hatalar, kodla)) {
    ornekle(type, kimlikler, `Kartlar (${type})`);
  }
  for (const katalog of kataloglar) {
    if (katalog?.id === KART_KATALOGU) continue;
    const ad = `${katalog?.name} (${katalog?.type})`;
    if (katalog?.id === SERI_KATALOGU) {
      ornekle(katalog.type, await serileriDenetle(oku, katalog, ad, hatalar), ad);
      continue;
    }
    const { sayi, kimlikler, tam } = await satirDenetle(oku, katalog ?? {}, ad, hatalar);
    // Yarım okunan satırın sayısı bilinmez.
    if (tam && sayi < AZ_ICERIK && !zorunluTur(katalog)) uyarilar.push(`${ad}: ${sayi} içerik`);
    ornekle(katalog?.type, kimlikler, ad);
    for (const secenek of secenekler(katalog)) {
      await satirDenetle(oku, katalog, `${ad} ${secenek}`, hatalar, kodla(secenek));
    }
  }
  await cinemetaDenetle(ornekler, getir, uyarilar);
  return { hatalar, uyarilar };
}

async function ana() {
  const kok = process.argv[2];
  if (!kok) {
    console.error("Kullanım: node araclar/denetle.mjs <adres ya da klasör>");
    process.exitCode = 1;
    return;
  }
  const { hatalar, uyarilar } = await denetle({ kok, getir: fetch });
  for (const hata of hatalar) console.log(`HATA: ${hata}`);
  for (const uyari of uyarilar) console.log(`UYARI: ${uyari}`);
  console.log(`${hatalar.length} hata, ${uyarilar.length} uyarı`);
  if (hatalar.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await ana();
