// Bir satırın içeriğini TMDB discover sayfalarından toplar.
const AFIS = "https://image.tmdb.org/t/p/w342";
const ARKA = "https://image.tmdb.org/t/p/w1280";
const KONU_SINIRI = 400;
const SAYFA_OGESI = 20;
const SAYFA_SINIRI = 500;
const AYNI_ANDA = 10;
const ILK_YIL = 1950;
const AYNI_ANDA_SORGU = 8;
const AYNI_ANDA_KONU = 20;
const KONU_BILDIRIM = 5000;
const TREND_SAYFA_SINIRI = 100;

const TIPLER = {
  movie: { yol: "movie", ad: "title", ozgunAd: "original_title", tarih: "release_date", suzgec: "primary_release_date" },
  series: { yol: "tv", ad: "name", ozgunAd: "original_name", tarih: "first_air_date", suzgec: "first_air_date" },
};

const adOzgunKaldi = (oge, tip) =>
  !oge[tip.ad] || (!["tr", "en"].includes(oge.original_language) && oge[tip.ad] === oge[tip.ozgunAd]);

export function ingilizceGerekli(oge, type) {
  const tip = TIPLER[type];
  return !oge.overview?.trim() || (oge.original_language !== "tr" && adOzgunKaldi(oge, tip));
}

function konuKes(konu) {
  if (konu.length <= KONU_SINIRI) return konu;
  const parca = konu.slice(0, KONU_SINIRI);
  const bosluk = parca.lastIndexOf(" ");
  return `${parca.slice(0, bosluk > 0 ? bosluk : KONU_SINIRI - 1).trimEnd()}…`;
}

export function ogeyeCevir(tr, en, type, turAdlari) {
  const tip = TIPLER[type];
  let ad = tr[tip.ad];
  if (tr.original_language === "tr") ad = tr[tip.ozgunAd] || ad;
  else if (adOzgunKaldi(tr, tip)) ad = en?.[tip.ad] || ad;
  if (tr.adult || !ad || !tr.poster_path) return null;
  const konu = tr.overview?.trim() || en?.overview?.trim();
  return {
    tmdb: tr.id,
    type,
    dil: tr.original_language,
    ad,
    afis: AFIS + tr.poster_path,
    arka: tr.backdrop_path ? ARKA + tr.backdrop_path : null,
    konu: konu ? konuKes(konu) : null,
    yil: Number(tr[tip.tarih]?.slice(0, 4)) || null,
    turler: (tr.genre_ids ?? []).flatMap((no) => turAdlari.get(no) ?? []),
    pop: tr.popularity ?? 0,
    tarih: tr[tip.tarih] || null,
    puan: tr.vote_average ?? 0,
    oy: tr.vote_count ?? 0,
    yerli: tr.original_language === "tr" || Boolean(tr.origin_country?.includes("TR")),
  };
}

export async function turAdlariniAl(tmdb, type) {
  const yol = `/genre/${TIPLER[type].yol}/list`;
  const yanit = await tmdb.al(yol, { language: "tr-TR" });
  if (!yanit?.genres) throw new Error(`TMDB tür listesi alınamadı: ${yol}`);
  return new Map(yanit.genres.map((t) => [t.id, t.name]));
}

// Sağlayıcı numarası -> bulunduğu ülkeler.
export async function bolgeleriAl(tmdb) {
  const al = async (type) => {
    const yol = `/watch/providers/${TIPLER[type].yol}`;
    const yanit = await tmdb.al(yol);
    // Boş liste platform satırlarını sessizce boşaltır.
    if (!yanit?.results?.length) throw new Error(`TMDB yayımcı listesi alınamadı: ${yol}`);
    return new Map(yanit.results.map((y) => [y.provider_id, Object.keys(y.display_priorities ?? {})]));
  };
  return { movie: await al("movie"), series: await al("series") };
}

// Haftanın trendleri: tmdbNo -> sıra.
export async function trendAl(tmdb, type) {
  const yol = `/trending/${TIPLER[type].yol}/week`;
  const al = async (page) => {
    const yanit = await tmdb.al(yol, { page });
    if (!yanit?.results) throw new Error(`TMDB sayfa alınamadı: ${yol} sayfa ${page}`);
    return yanit;
  };
  const ilk = await al(1);
  const sayfalar = [ilk];
  const son = Math.min(ilk.total_pages ?? 1, TREND_SAYFA_SINIRI);
  for (let sira = 2; sira <= son; sira += AYNI_ANDA) {
    const adet = Math.min(AYNI_ANDA, son - sira + 1);
    sayfalar.push(...await Promise.all(Array.from({ length: adet }, (_, i) => al(sira + i))));
  }
  const siralar = new Map();
  for (const { id } of sayfalar.flatMap((s) => s.results)) if (!siralar.has(id)) siralar.set(id, siralar.size);
  return siralar;
}

async function sayfaAl(tmdb, type, sorgu, page, language) {
  const yol = `/discover/${TIPLER[type].yol}`;
  const yanit = await tmdb.al(yol, { sort_by: "popularity.desc", ...sorgu, language, page });
  return yanit;
}

// Süren İngilizce istekleri: bellek -> (anahtar -> söz). Eşzamanlı sorgular aynı öğeyi iki kez istemesin.
const surenler = new WeakMap();

// Bir sayfayı öğelere çevirir; bellekte olmayan gerektiriyorsa aynı sayfanın İngilizcesini de alır.
async function cevirSayfa(tmdb, type, sorgu, page, yanit, turAdlari, bellek) {
  if (!surenler.has(bellek)) surenler.set(bellek, new Map());
  const suren = surenler.get(bellek);
  const anahtar = (o) => `${type}:${o.id}`;
  const yaz = (o, en) => bellek.set(anahtar(o), ogeyeCevir(o, en, type, turAdlari));
  const beklenen = [];
  const eksik = [];
  for (const o of yanit.results) {
    if (bellek.has(anahtar(o))) continue;
    if (suren.has(anahtar(o))) beklenen.push(suren.get(anahtar(o)));
    else if (!o.adult && o.poster_path && ingilizceGerekli(o, type)) eksik.push(o);
    else yaz(o);
  }
  if (eksik.length) {
    const istek = sayfaAl(tmdb, type, sorgu, page, "en-US").then((ingilizce) => {
      const en = new Map(ingilizce.results.map((o) => [o.id, o]));
      for (const o of eksik) yaz(o, en.get(o.id));
    });
    for (const o of eksik) suren.set(anahtar(o), istek);
    beklenen.push(istek.finally(() => eksik.forEach((o) => suren.delete(anahtar(o)))));
  }
  await Promise.all(beklenen);
  return yanit.results.flatMap((o) => bellek.get(anahtar(o)) ?? []);
}

// İlk sayfası alınmış sorgunun kalanını toplar; enCok dolunca durur.
async function sayfalariTopla(tmdb, type, sorgu, ilk, turAdlari, bellek, toplanan, enCok = Infinity) {
  const ekle = (ogeler) => {
    for (const oge of ogeler) if (!toplanan.has(oge.tmdb)) toplanan.set(oge.tmdb, oge);
  };
  ekle(await cevirSayfa(tmdb, type, sorgu, 1, ilk, turAdlari, bellek));
  const son = Math.min(ilk.total_pages ?? 1, SAYFA_SINIRI);
  let sira = 2;
  while (sira <= son && toplanan.size < enCok) {
    const adet = Math.min(AYNI_ANDA, son - sira + 1, Math.ceil((enCok - toplanan.size) / SAYFA_OGESI));
    const sayfalar = await Promise.all(Array.from({ length: adet }, async (_, i) => {
      const page = sira + i;
      const yanit = await sayfaAl(tmdb, type, sorgu, page, "tr-TR");
      return cevirSayfa(tmdb, type, sorgu, page, yanit, turAdlari, bellek);
    }));
    sayfalar.forEach(ekle);
    sira += adet;
  }
}

const oncekiGun = (gun) => new Date(Date.parse(gun) - 86400000).toISOString().slice(0, 10);

// Sorgunun tarih aralığını verilen başlangıç günlerinden boşluksuz dilimlere ayırır.
function dilimle(sorgu, suzgec, baslangiclar) {
  const alt = sorgu[`${suzgec}.gte`];
  const ust = sorgu[`${suzgec}.lte`];
  const kesimler = baslangiclar.filter((g) => (!alt || g > alt) && (!ust || g <= ust));
  return [alt, ...kesimler].map((bas, i) => {
    const dilim = { ...sorgu };
    const bit = i < kesimler.length ? oncekiGun(kesimler[i]) : ust;
    if (bas) dilim[`${suzgec}.gte`] = bas;
    if (bit) dilim[`${suzgec}.lte`] = bit;
    return dilim;
  });
}

const yillar = () =>
  Array.from({ length: new Date().getFullYear() - ILK_YIL + 2 }, (_, i) => `${ILK_YIL + i}-01-01`);
const aylar = (yil) => Array.from({ length: 11 }, (_, i) => `${yil}-${String(i + 2).padStart(2, "0")}-01`);

async function sorguyuTopla(tmdb, type, sorgu, turAdlari, bellek, enCok, toplanan) {
  const topla = (s, ilk, sinir) => sayfalariTopla(tmdb, type, s, ilk, turAdlari, bellek, toplanan, sinir);
  const ilk = await sayfaAl(tmdb, type, sorgu, 1, "tr-TR");
  const bolunecek = ilk.total_pages > SAYFA_SINIRI && (enCok ?? Infinity) > SAYFA_SINIRI * SAYFA_OGESI;
  if (!bolunecek) {
    await topla(sorgu, ilk, enCok ?? Infinity);
    return;
  }
  // Tarihsiz yapımlar dilimlere girmez: popüler olanlar bölünmemiş sorgudan gelir.
  await topla(sorgu, ilk);
  const { suzgec } = TIPLER[type];
  for (const yil of dilimle(sorgu, suzgec, yillar())) {
    const yilIlk = await sayfaAl(tmdb, type, yil, 1, "tr-TR");
    const bas = yil[`${suzgec}.gte`];
    if (yilIlk.total_pages <= SAYFA_SINIRI || !bas) {
      await topla(yil, yilIlk);
      continue;
    }
    for (const ay of dilimle(yil, suzgec, aylar(bas.slice(0, 4)))) {
      const ayIlk = await sayfaAl(tmdb, type, ay, 1, "tr-TR");
      await topla(ay, ayIlk);
    }
  }
}

const sirala = (ogeler) => [...ogeler].sort((a, b) => b.pop - a.pop || a.tmdb - b.tmdb);
// Kendi sıralamasını isteyen sorguda TMDB'nin sırası kalır.
const diz = (ogeler, sorgu) => (sorgu.sort_by ? [...ogeler] : sirala(ogeler));

// bellek: "type:tmdbNo" -> öğe ya da null (elenmiş); satırlar arasında paylaşılır.
// kapsam: tmdbNo -> { kendi, tr, studyo, ulke }: platformun kendi yapımı mı, Türkiye'de var mı,
// Türkiye'deki film platformun stüdyosundan mı, kaç ülkede var.
export async function satiriCek(tmdb, satir, turAdlari, bellek = new Map(), kapsam = new Map()) {
  // İlk hatadan sonra hiçbir sorgu yeni istek başlatmaz.
  let ilkHata;
  const istemci = {
    al: async (yol, parametreler) => {
      if (ilkHata) throw ilkHata;
      try {
        const yanit = await tmdb.al(yol, parametreler);
        // Eksik sayfa sessizce geçilirse liste eksik yayınlanır.
        if (!yanit?.results) throw new Error(`TMDB sayfa alınamadı: ${yol} sayfa ${parametreler.page}`);
        return yanit;
      } catch (hata) {
        ilkHata ??= hata;
        throw hata;
      }
    },
  };
  const sonuclar = [];
  const kalan = satir.sorgular.entries();
  const isci = async () => {
    for (const [sira, sorgu] of kalan) {
      if (ilkHata) throw ilkHata;
      const toplanan = new Map();
      await sorguyuTopla(istemci, satir.type, sorgu, turAdlari, bellek, satir.enCok, toplanan);
      sonuclar[sira] = diz(toplanan.values(), sorgu).slice(0, satir.enCok ?? toplanan.size);
    }
  };
  await Promise.all(Array.from({ length: AYNI_ANDA_SORGU }, isci));
  sonuclar.forEach((liste, sira) => {
    const bolge = satir.sorgular[sira].watch_region;
    for (const { tmdb: no } of liste) {
      if (!kapsam.has(no)) kapsam.set(no, { kendi: false, tr: false, studyo: false, ulke: 0 });
      const bilgi = kapsam.get(no);
      if (bolge) bilgi.ulke += 1;
      else bilgi.kendi = true;
      if (bolge === "TR") bilgi.tr = true;
    }
  });
  if (satir.studyo) {
    const studyodan = new Map();
    await sorguyuTopla(istemci, satir.type, satir.studyo, turAdlari, bellek, null, studyodan);
    for (const no of studyodan.keys()) if (kapsam.has(no)) kapsam.get(no).studyo = true;
  }
  const hepsi = new Map();
  for (const oge of sonuclar.flat()) if (!hepsi.has(oge.tmdb)) hepsi.set(oge.tmdb, oge);
  return satir.sorgular.some((s) => s.sort_by) ? [...hepsi.values()] : sirala(hepsi.values());
}

// Konusu boş kalanlara özgün dildeki, yoksa ilk dolu çeviriyi yazar.
export async function konulariTamamla(tmdb, ogeler, bildir = () => {}) {
  const eksik = new Map(); // "type:tmdbNo" -> aynı içeriğin öğeleri
  for (const oge of ogeler) {
    if (oge.konu !== null) continue;
    const anahtar = `${oge.type}:${oge.tmdb}`;
    if (!eksik.has(anahtar)) eksik.set(anahtar, []);
    eksik.get(anahtar).push(oge);
  }
  const kalan = eksik.values();
  let durdu = false;
  let biten = 0;
  const isci = async () => {
    for (const ayni of kalan) {
      if (durdu) return;
      try {
        const [{ type, tmdb: no, dil }] = ayni;
        const yanit = await tmdb.al(`/${TIPLER[type].yol}/${no}/translations`);
        const dolular = (yanit?.translations ?? []).filter((c) => c.data?.overview?.trim());
        const secilen = dolular.find((c) => c.iso_639_1 === dil) ?? dolular[0];
        if (secilen) for (const oge of ayni) oge.konu = konuKes(secilen.data.overview.trim());
        if (++biten % KONU_BILDIRIM === 0) bildir(`Konular: ${biten}/${eksik.size}`);
      } catch (hata) {
        durdu = true;
        throw hata;
      }
    }
  };
  await Promise.all(Array.from({ length: AYNI_ANDA_KONU }, isci));
}
