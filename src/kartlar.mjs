// Ana sayfa kartlarının listeleri: ayardaki tarifleri (trend, sorgu, ödül) içerik listesine çevirir.
import { YENI_GUN } from "../ayar/kartlar.mjs";
import { ingilizceGerekli, ogeyeCevir, satiriCek } from "./cek.mjs";
import { agirlikli } from "./siralama.mjs";

const EN_COK = 300;
const PUAN_HAVUZU = 500;
const AYNI_ANDA_KART = 8;
const AYNI_ANDA_NO = 10;
const TIPLER = [
  { type: "movie", alan: "film", yol: "movie", tarih: "primary_release_date" },
  { type: "series", alan: "dizi", yol: "tv", tarih: "first_air_date" },
];

const WIKIDATA = "https://query.wikidata.org/sparql";
const WIKIDATA_ZAMAN_ASIMI = 60_000;
// Sabit listeler 2026 sonuna kadardır.
const YENI_ODUL_BASI = "2027-01-01T00:00:00Z";
const ODUL_QID = {
  "oscar-film": "Q102427", "altin-palmiye": "Q179808", "altin-ayi": "Q154590", "altin-aslan": "Q209459",
  "oscar-uluslararasi": "Q105304", "oscar-animasyon": "Q106800", bafta: "Q139184",
  "altin-kure-drama": "Q1011509", "altin-kure-komedi": "Q670282", "altin-kure-dizi-drama": "Q1255198",
  "altin-kure-dizi-komedi": "Q596294", "emmy-drama": "Q989438", "emmy-komedi": "Q2110156",
};

// ödül -> { movie: [tmdbNo], series: [tmdbNo] }
export async function yeniKazananlar(getir) {
  const sorgu = `SELECT ?odul ?film ?dizi WHERE {
  VALUES ?odul { ${Object.values(ODUL_QID).map((q) => `wd:${q}`).join(" ")} }
  ?s p:P166 ?o. ?o ps:P166 ?odul; pq:P585 ?t.
  FILTER(?t >= "${YENI_ODUL_BASI}"^^xsd:dateTime)
  OPTIONAL { ?s wdt:P4947 ?film } OPTIONAL { ?s wdt:P4983 ?dizi }
}`;
  const yanit = await getir(`${WIKIDATA}?query=${encodeURIComponent(sorgu)}`, {
    headers: { accept: "application/sparql-results+json", "user-agent": "nuvio-katalog/1.0" },
    signal: AbortSignal.timeout(WIKIDATA_ZAMAN_ASIMI),
  });
  if (!yanit.ok) throw new Error(`HTTP ${yanit.status}`);
  const satirlar = (await yanit.json())?.results?.bindings;
  if (!Array.isArray(satirlar)) throw new Error("bozuk içerik");
  const adlar = new Map(Object.entries(ODUL_QID).map(([ad, qid]) => [qid, ad]));
  const sonuc = {};
  for (const { odul, film, dizi } of satirlar) {
    const ad = adlar.get(odul?.value.split("/").at(-1));
    if (!ad) continue;
    sonuc[ad] ??= { movie: [], series: [] };
    for (const [type, deger] of [["movie", film], ["series", dizi]]) {
      const no = Number(deger?.value);
      if (no > 0) sonuc[ad][type].push(no);
    }
  }
  // Yanıt sırası belirsizdir.
  for (const kayit of Object.values(sonuc)) for (const nolar of Object.values(kayit)) nolar.sort((a, b) => a - b);
  return sonuc;
}

// Numarası bilinen içerikler, verilen sırada; TMDB'de olmayan (404) atlanır.
async function nolardan(tmdb, { type, yol }, nolar, turAdlari, bellek) {
  const al = async (no, language) => {
    const yanit = await tmdb.al(`/${yol}/${no}`, { language });
    return yanit && { ...yanit, genre_ids: (yanit.genres ?? []).map((t) => t.id) };
  };
  const bir = async (no) => {
    const anahtar = `${type}:${no}`;
    if (!bellek.has(anahtar)) {
      const tr = await al(no, "tr-TR");
      const en = tr && !tr.adult && tr.poster_path && ingilizceGerekli(tr, type) ? await al(no, "en-US") : undefined;
      bellek.set(anahtar, tr ? ogeyeCevir(tr, en, type, turAdlari) : null);
    }
    return bellek.get(anahtar);
  };
  const ogeler = [];
  for (let i = 0; i < nolar.length; i += AYNI_ANDA_NO) {
    ogeler.push(...await Promise.all(nolar.slice(i, i + AYNI_ANDA_NO).map(bir)));
  }
  return ogeler.filter(Boolean);
}

async function sorgudan(tmdb, { type, tarih }, { sorgu, yeni, sira }, turAdlari, bellek, bugun) {
  const ust = sorgu[`${tarih}.lte`];
  const s = { ...sorgu, [`${tarih}.lte`]: ust && ust < bugun ? ust : bugun, include_adult: "false" };
  if (yeni) s[`${tarih}.gte`] = new Date(Date.parse(bugun) - YENI_GUN * 86400000).toISOString().slice(0, 10);
  const puanli = sira === "puan";
  if (puanli) s.sort_by = "vote_average.desc";
  const liste = await satiriCek(tmdb, { type, sorgular: [s], enCok: puanli ? PUAN_HAVUZU : EN_COK }, turAdlari, bellek);
  return puanli ? liste.sort((a, b) => agirlikli(b) - agirlikli(a) || a.tmdb - b.tmdb).slice(0, EN_COK) : liste;
}

// Her (kart, tür) için { type, ad, ogeler }; ayardaki sırayla, film önce.
export async function kartlariCek({
  tmdb, koleksiyonlar, oduller, trendler, turAdlari, bellek = new Map(), bugun, getir, bildir = () => {},
}) {
  const isler = koleksiyonlar.flatMap((k) => k.kartlar).flatMap((kart) =>
    TIPLER.filter((tip) => kart[tip.alan]).map((tip) => ({ tip, ad: kart.ad, kaynak: kart[tip.alan] })));

  let yeniler = {};
  if (getir && isler.some((i) => i.kaynak.oduller)) {
    try {
      yeniler = await yeniKazananlar(getir);
    } catch (hata) {
      bildir(`UYARI: Wikidata'dan yeni ödüller alınamadı, sabit liste kullanılıyor: ${hata.message}`);
    }
  }

  const ogeleriAl = async ({ tip, kaynak }) => {
    const { type } = tip;
    if (kaynak.trend) return nolardan(tmdb, tip, [...trendler[type].keys()], turAdlari[type], bellek);
    if (kaynak.sorgu) return sorgudan(tmdb, tip, kaynak, turAdlari[type], bellek, bugun);
    const nolar = new Set(kaynak.oduller.flatMap((ad) => [...oduller[ad].nolar, ...(yeniler[ad]?.[type] ?? [])]));
    const ogeler = await nolardan(tmdb, tip, [...nolar], turAdlari[type], bellek);
    return ogeler.sort((a, b) => (b.tarih ?? "").localeCompare(a.tarih ?? "") || a.tmdb - b.tmdb);
  };

  const sonuc = [];
  const kalan = isler.entries();
  let durdu = false;
  const isci = async () => {
    for (const [sira, is] of kalan) {
      if (durdu) return;
      try {
        sonuc[sira] = { type: is.tip.type, ad: is.ad, ogeler: await ogeleriAl(is) };
      } catch (hata) {
        durdu = true;
        throw hata;
      }
    }
  };
  await Promise.all(Array.from({ length: AYNI_ANDA_KART }, isci));
  return sonuc;
}
