import { test } from "node:test";
import assert from "node:assert/strict";
import { satiriCek, ogeyeCevir, turAdlariniAl } from "../src/cek.mjs";

const film = (id, ek = {}) => ({
  id, title: `Film ${id}`, original_title: `Original ${id}`, original_language: "en",
  overview: "Konu", poster_path: `/${id}.jpg`, backdrop_path: `/b${id}.jpg`,
  release_date: "2020-05-01", genre_ids: [27], popularity: 1000 - id, adult: false, ...ek,
});
const dizi = (liste, n) => Array.from({ length: n }, (_, i) => film(liste + i));
const satir = (ek = {}) => ({
  id: "x", type: "movie", enCok: null, sorgular: [{ q: "a" }], yedekSorgular: [], ...ek,
});
const turAdlari = new Map([[27, "Korku"]]);

// yanit(parametreler, yol) bir sayfa döner; bütün çağrılar kaydedilir.
function sahte(yanit) {
  const cagrilar = [];
  return {
    cagrilar,
    al: async (yol, p = {}) => {
      cagrilar.push({ yol, ...p });
      return yanit(p, yol);
    },
  };
}
const sayfa = (results, total_pages = 1) => ({ results, total_pages });

test("aynı içerik iki sayfada gelirse bir kez yer alır", async () => {
  const tmdb = sahte((p) => sayfa(p.page === 1 ? [film(1), film(2)] : [film(2), film(3)], 2));
  const sonuc = await satiriCek(tmdb, satir(), turAdlari);
  assert.deepEqual(sonuc.map((o) => o.tmdb), [1, 2, 3]);
});

test("birden çok sorgu birleşir ve pop'a göre sıralanır", async () => {
  const tmdb = sahte((p) => sayfa(p.q === "a"
    ? [film(5, { popularity: 10 }), film(3, { popularity: 7 })]
    : [film(4, { popularity: 20 }), film(2, { popularity: 7 }), film(5, { popularity: 10 })]));
  const sonuc = await satiriCek(tmdb, satir({ sorgular: [{ q: "a" }, { q: "b" }] }), turAdlari);
  assert.deepEqual(sonuc.map((o) => o.tmdb), [4, 5, 2, 3]);
});

test("sorgular boş dönerse yedekSorgular denenir, doluysa denenmez", async () => {
  const s = satir({ yedekSorgular: [{ q: "y" }] });
  const bos = sahte((p) => sayfa(p.q === "y" ? [film(9)] : [], p.q === "y" ? 1 : 0));
  assert.deepEqual((await satiriCek(bos, s, turAdlari)).map((o) => o.tmdb), [9]);
  const dolu = sahte(() => sayfa([film(1)]));
  await satiriCek(dolu, s, turAdlari);
  assert.ok(dolu.cagrilar.every((c) => c.q === "a"));
});

test("discover yolu, dil ve sıralama parametreleri", async () => {
  const tmdb = sahte(() => sayfa([]));
  await satiriCek(tmdb, satir({ type: "series" }), turAdlari);
  assert.deepEqual(tmdb.cagrilar, [
    { yol: "/discover/tv", q: "a", language: "tr-TR", sort_by: "popularity.desc", page: 1 },
  ]);
});

test("enCok aşılmaz ve gereksiz sayfa istenmez", async () => {
  const tmdb = sahte((p) => sayfa(dizi(p.page * 100, 20), 100));
  const sonuc = await satiriCek(tmdb, satir({ enCok: 40 }), turAdlari);
  assert.equal(sonuc.length, 40);
  assert.equal(tmdb.cagrilar.length, 2);
});

test("eleme yüzünden eksik kalırsa sıradaki sayfa istenir", async () => {
  const tmdb = sahte((p) => {
    const liste = dizi(p.page * 100, 20);
    if (p.page === 1) liste[0].poster_path = null;
    return sayfa(liste, 100);
  });
  const sonuc = await satiriCek(tmdb, satir({ enCok: 40 }), turAdlari);
  assert.equal(sonuc.length, 40);
  assert.equal(tmdb.cagrilar.length, 3);
});

test("ara sayfa null ya da results'sız gelirse hata atar", async () => {
  for (const kotu of [null, { total_pages: 3 }]) {
    const tmdb = sahte((p) => (p.page === 2 ? kotu : sayfa([film(p.page)], 3)));
    await assert.rejects(satiriCek(tmdb, satir(), turAdlari), /sayfa/);
  }
});

// Tarih aralığına uyan yapımları sayfalayan sahte katalog; kapasite dışı sayfalar boş döner.
function katalog(filmler, sayfaSayisi) {
  return sahte((p) => {
    const alt = p["primary_release_date.gte"];
    const ust = p["primary_release_date.lte"];
    const uyan = filmler.filter((f) => (!alt || f.release_date >= alt) && (!ust || (f.release_date && f.release_date <= ust)));
    const toplam = sayfaSayisi(alt, ust);
    return sayfa(p.page === 1 ? uyan : [], toplam);
  });
}
const gunSonrasi = (gun) => new Date(Date.parse(gun) + 86400000).toISOString().slice(0, 10);
function araliklar(tmdb) {
  const hepsi = tmdb.cagrilar
    .filter((c) => c.page === 1 && (c["primary_release_date.gte"] || c["primary_release_date.lte"]))
    .map((c) => [c["primary_release_date.gte"], c["primary_release_date.lte"]]);
  return hepsi.sort((a, b) => (a[0] ?? "").localeCompare(b[0] ?? ""));
}

test("500 sayfayı aşan sorgu yıllara bölünür, içerik kaybolmaz", async () => {
  const filmler = [
    film(1, { release_date: "1902-01-01" }),
    film(2, { release_date: "1999-12-31" }),
    film(3, { release_date: "2000-01-01" }),
    film(4, { release_date: "2035-03-03" }),
    film(5, { release_date: "" }),
  ];
  const tmdb = katalog(filmler, (alt, ust) => (!alt && !ust ? 700 : 1));
  const sonuc = await satiriCek(tmdb, satir(), turAdlari);
  assert.deepEqual(sonuc.map((o) => o.tmdb), [1, 2, 3, 4, 5]);

  const dilimler = araliklar(tmdb);
  assert.equal(dilimler[0][0], undefined);
  assert.equal(dilimler.at(-1)[1], undefined);
  for (let i = 1; i < dilimler.length; i++) assert.equal(dilimler[i][0], gunSonrasi(dilimler[i - 1][1]));
  // Bölünmemiş sorgunun ilk 500 sayfası da alınır.
  const duz = tmdb.cagrilar.filter((c) => !c["primary_release_date.gte"] && !c["primary_release_date.lte"]);
  assert.equal(duz.length, 500);
});

test("bölmede sorgudaki .lte aşılmaz, yıl da aşarsa aylara bölünür", async () => {
  const s = satir({ sorgular: [{ "primary_release_date.lte": "2027-01-15" }] });
  const tmdb = katalog([film(1, { release_date: "2024-07-10" })], (alt, ust) => {
    if (!alt && ust === "2027-01-15") return 700;
    return alt === "2024-01-01" && ust === "2024-12-31" ? 600 : 1;
  });
  const sonuc = await satiriCek(tmdb, s, turAdlari);
  assert.deepEqual(sonuc.map((o) => o.tmdb), [1]);
  const dilimler = araliklar(tmdb);
  assert.ok(dilimler.every(([, ust]) => ust <= "2027-01-15"));
  const aylar = dilimler.filter(([alt, ust]) => alt?.startsWith("2024") && ust.slice(0, 7) === alt.slice(0, 7));
  assert.equal(aylar.length, 12);
  assert.deepEqual(aylar[1], ["2024-02-01", "2024-02-29"]);
});

test("enCok 500 sayfaya sığıyorsa bölünmez", async () => {
  const tmdb = sahte((p) => sayfa(dizi(p.page * 100, 20), 700));
  await satiriCek(tmdb, satir({ enCok: 100 }), turAdlari);
  assert.equal(tmdb.cagrilar.length, 5);
  assert.ok(tmdb.cagrilar.every((c) => !c["primary_release_date.gte"]));
});

test("afişsiz ve adult öğe atılır", async () => {
  const tmdb = sahte(() => sayfa([film(1, { poster_path: null }), film(2, { adult: true }), film(3)]));
  assert.deepEqual((await satiriCek(tmdb, satir(), turAdlari)).map((o) => o.tmdb), [3]);
});

const ikiDil = (tr, en) => sahte((p) => sayfa([p.language === "en-US" ? en : tr]));

test("Türkçe ad yoksa İngilizce ad kullanılır", async () => {
  const tr = film(1, { title: "千と千尋", original_title: "千と千尋", original_language: "ja" });
  const tmdb = ikiDil(tr, film(1, { title: "Spirited Away" }));
  assert.equal((await satiriCek(tmdb, satir(), turAdlari))[0].ad, "Spirited Away");
});

test("İngilizce ad boşsa eldeki ad kalır, hiç adı olmayan atılır", () => {
  const tr = film(1, { title: "千", original_title: "千", original_language: "ja" });
  assert.equal(ogeyeCevir(tr, film(1, { title: "" }), "movie", turAdlari).ad, "千");
  assert.equal(ogeyeCevir(film(2, { title: "", original_title: "" }), undefined, "movie", turAdlari), null);
});

test("Türk yapımında özgün ad korunur", async () => {
  const tr = film(1, { title: "The Wing", original_title: "Kanat", original_language: "tr", overview: "" });
  const tmdb = ikiDil(tr, film(1, { title: "Wing", overview: "Plot" }));
  const [oge] = await satiriCek(tmdb, satir(), turAdlari);
  assert.equal(oge.ad, "Kanat");
});

test("Türkçe konu yoksa İngilizce konu kullanılır", async () => {
  const tmdb = ikiDil(film(1, { overview: "" }), film(1, { overview: "Plot" }));
  const [oge] = await satiriCek(tmdb, satir(), turAdlari);
  assert.equal(oge.konu, "Plot");
  assert.equal(oge.ad, "Film 1");
});

test("İngilizce sayfa yalnızca gerekince istenir", async () => {
  const tmdb = sahte(() => sayfa([
    film(1), film(2, { title: "Kanat", original_title: "Kanat", original_language: "tr" }),
  ]));
  await satiriCek(tmdb, satir(), turAdlari);
  assert.equal(tmdb.cagrilar.filter((c) => c.language === "en-US").length, 0);
});

test("sorgusuz satır boş dizi döner", async () => {
  const tmdb = sahte(() => assert.fail("istek beklenmiyordu"));
  assert.deepEqual(await satiriCek(tmdb, satir({ sorgular: [] }), turAdlari), []);
});

test("ogeyeCevir alanları: dizi, tür adları, yıl, arka, konu kesme", () => {
  const uzun = "sözcük ".repeat(100).trim();
  const oge = ogeyeCevir({
    id: 7, name: "Dizi", original_name: "Show", original_language: "en", overview: uzun,
    poster_path: "/p.jpg", backdrop_path: null, first_air_date: "", genre_ids: [27, 999], popularity: 3,
  }, undefined, "series", turAdlari);
  assert.deepEqual({ ...oge, konu: undefined }, {
    tmdb: 7, type: "series", ad: "Dizi", afis: "https://image.tmdb.org/t/p/w342/p.jpg",
    arka: null, konu: undefined, yil: null, turler: ["Korku"], pop: 3,
  });
  assert.ok(oge.konu.length <= 400);
  assert.ok(oge.konu.endsWith("sözcük…"));
  const f = ogeyeCevir(film(1), undefined, "movie", turAdlari);
  assert.equal(f.yil, 2020);
  assert.equal(f.arka, "https://image.tmdb.org/t/p/w1280/b1.jpg");
});

test("turAdlariniAl numarayı ada çevirir", async () => {
  const tmdb = sahte(() => ({ genres: [{ id: 27, name: "Korku" }] }));
  assert.deepEqual(await turAdlariniAl(tmdb, "series"), new Map([[27, "Korku"]]));
  assert.deepEqual(tmdb.cagrilar, [{ yol: "/genre/tv/list", language: "tr-TR" }]);
});
