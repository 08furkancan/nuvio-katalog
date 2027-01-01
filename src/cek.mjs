// Bir satırın içeriğini TMDB discover sayfalarından toplar.
const AFIS = "https://image.tmdb.org/t/p/w342";
const ARKA = "https://image.tmdb.org/t/p/w1280";
const KONU_SINIRI = 400;
const SAYFA_OGESI = 20;
const SAYFA_SINIRI = 500;
const AYNI_ANDA = 10;
const ILK_YIL = 1950;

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
    ad,
    afis: AFIS + tr.poster_path,
    arka: tr.backdrop_path ? ARKA + tr.backdrop_path : null,
    konu: konu ? konuKes(konu) : null,
    yil: Number(tr[tip.tarih]?.slice(0, 4)) || null,
    turler: (tr.genre_ids ?? []).flatMap((no) => turAdlari.get(no) ?? []),
    pop: tr.popularity ?? 0,
  };
}

export async function turAdlariniAl(tmdb, type) {
  const yol = `/genre/${TIPLER[type].yol}/list`;
  const yanit = await tmdb.al(yol, { language: "tr-TR" });
  if (!yanit?.genres) throw new Error(`TMDB tür listesi alınamadı: ${yol}`);
  return new Map(yanit.genres.map((t) => [t.id, t.name]));
}

async function sayfaAl(tmdb, type, sorgu, page, language) {
  const yol = `/discover/${TIPLER[type].yol}`;
  const yanit = await tmdb.al(yol, { ...sorgu, language, sort_by: "popularity.desc", page });
  // Eksik sayfa sessizce geçilirse liste eksik yayınlanır.
  if (!yanit?.results) throw new Error(`TMDB sayfa alınamadı: ${yol} sayfa ${page}`);
  return yanit;
}

// Bir sayfayı öğelere çevirir; gerekiyorsa aynı sayfanın İngilizcesini de alır.
async function cevirSayfa(tmdb, type, sorgu, page, yanit, turAdlari) {
  let en = new Map();
  if (yanit.results.some((o) => !o.adult && o.poster_path && ingilizceGerekli(o, type))) {
    const ingilizce = await sayfaAl(tmdb, type, sorgu, page, "en-US");
    en = new Map(ingilizce.results.map((o) => [o.id, o]));
  }
  return yanit.results.flatMap((o) => ogeyeCevir(o, en.get(o.id), type, turAdlari) ?? []);
}

// İlk sayfası alınmış sorgunun kalanını toplar; enCok dolunca durur.
async function sayfalariTopla(tmdb, type, sorgu, ilk, turAdlari, toplanan, enCok = Infinity) {
  const ekle = (ogeler) => {
    for (const oge of ogeler) if (!toplanan.has(oge.tmdb)) toplanan.set(oge.tmdb, oge);
  };
  ekle(await cevirSayfa(tmdb, type, sorgu, 1, ilk, turAdlari));
  const son = Math.min(ilk.total_pages ?? 1, SAYFA_SINIRI);
  let sira = 2;
  while (sira <= son && toplanan.size < enCok) {
    const adet = Math.min(AYNI_ANDA, son - sira + 1, Math.ceil((enCok - toplanan.size) / SAYFA_OGESI));
    const sayfalar = await Promise.all(Array.from({ length: adet }, async (_, i) => {
      const page = sira + i;
      const yanit = await sayfaAl(tmdb, type, sorgu, page, "tr-TR");
      return cevirSayfa(tmdb, type, sorgu, page, yanit, turAdlari);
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

async function sorguyuTopla(tmdb, type, sorgu, turAdlari, enCok, toplanan) {
  const ilk = await sayfaAl(tmdb, type, sorgu, 1, "tr-TR");
  const bolunecek = ilk.total_pages > SAYFA_SINIRI && (enCok ?? Infinity) > SAYFA_SINIRI * SAYFA_OGESI;
  if (!bolunecek) {
    await sayfalariTopla(tmdb, type, sorgu, ilk, turAdlari, toplanan, enCok ?? Infinity);
    return;
  }
  // Tarihsiz yapımlar dilimlere girmez: popüler olanlar bölünmemiş sorgudan gelir.
  await sayfalariTopla(tmdb, type, sorgu, ilk, turAdlari, toplanan);
  const { suzgec } = TIPLER[type];
  for (const yil of dilimle(sorgu, suzgec, yillar())) {
    const yilIlk = await sayfaAl(tmdb, type, yil, 1, "tr-TR");
    const bas = yil[`${suzgec}.gte`];
    if (yilIlk.total_pages <= SAYFA_SINIRI || !bas) {
      await sayfalariTopla(tmdb, type, yil, yilIlk, turAdlari, toplanan);
      continue;
    }
    for (const ay of dilimle(yil, suzgec, aylar(bas.slice(0, 4)))) {
      const ayIlk = await sayfaAl(tmdb, type, ay, 1, "tr-TR");
      await sayfalariTopla(tmdb, type, ay, ayIlk, turAdlari, toplanan);
    }
  }
}

export async function satiriCek(tmdb, satir, turAdlari) {
  for (const sorgular of [satir.sorgular, satir.yedekSorgular]) {
    const hepsi = new Map();
    for (const sorgu of sorgular) {
      const toplanan = new Map();
      await sorguyuTopla(tmdb, satir.type, sorgu, turAdlari, satir.enCok, toplanan);
      for (const [no, oge] of toplanan) if (!hepsi.has(no)) hepsi.set(no, oge);
    }
    if (hepsi.size) {
      const sirali = [...hepsi.values()].sort((a, b) => b.pop - a.pop || a.tmdb - b.tmdb);
      return sirali.slice(0, satir.enCok ?? sirali.length);
    }
  }
  return [];
}
