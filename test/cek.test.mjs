import { test } from "node:test";
import assert from "node:assert/strict";
import { satiriCek, ogeyeCevir, turAdlariniAl, bolgeleriAl, konulariTamamla, trendAl } from "../src/cek.mjs";

const film = (id, ek = {}) => ({
  id, title: `Film ${id}`, original_title: `Original ${id}`, original_language: "en",
  overview: "Konu", poster_path: `/${id}.jpg`, backdrop_path: `/b${id}.jpg`,
  release_date: "2020-05-01", genre_ids: [27], popularity: 1000 - id, adult: false, ...ek,
});
const dizi = (liste, n) => Array.from({ length: n }, (_, i) => film(liste + i));
const satir = (ek = {}) => ({
  id: "x", type: "movie", enCok: null, sorgular: [{ q: "a" }], ...ek,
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
    tmdb: 7, type: "series", dil: "en", ad: "Dizi", afis: "https://image.tmdb.org/t/p/w342/p.jpg",
    arka: null, konu: undefined, yil: null, turler: ["Korku"], pop: 3, tarih: null, puan: 0, oy: 0, yerli: false,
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

test("aynı içerik için İngilizce bir kez istenir: sorgular ve satırlar arası", async () => {
  const bos = { overview: "" };
  const tmdb = sahte((p) => sayfa([film(1, bos), film(2, { poster_path: null, ...bos })]));
  const bellek = new Map();
  const iki = satir({ sorgular: [{ q: "a" }, { q: "b" }] });
  const ilk = await satiriCek(tmdb, iki, turAdlari, bellek);
  const sonra = await satiriCek(tmdb, satir({ sorgular: [{ q: "c" }] }), turAdlari, bellek);
  assert.equal(tmdb.cagrilar.filter((c) => c.language === "en-US").length, 1);
  assert.deepEqual([ilk.map((o) => o.tmdb), sonra.map((o) => o.tmdb)], [[1], [1]]);
  assert.equal(sonra[0], ilk[0]);
  assert.equal(bellek.get("movie:1"), ilk[0]);
  assert.equal(bellek.get("movie:2"), null);
});

test("sayfada yalnız bellekteki öğe İngilizce gerektiriyorsa istek yapılmaz", async () => {
  const bellek = new Map([["movie:1", null]]);
  const tmdb = sahte(() => sayfa([film(1, { overview: "" }), film(2)]));
  assert.deepEqual((await satiriCek(tmdb, satir(), turAdlari, bellek)).map((o) => o.tmdb), [2]);
  assert.equal(tmdb.cagrilar.length, 1);
});

const sorgulari = (n) => Array.from({ length: n }, (_, i) => ({ q: i }));
const bekle = () => new Promise((coz) => setImmediate(coz));

test("en çok 8 sorgu birden yürür, sonuç yanıt sırasından bağımsızdır", async () => {
  let suren = 0;
  let enFazla = 0;
  const tmdb = sahte(async (p) => {
    enFazla = Math.max(enFazla, ++suren);
    for (let i = 0; i < 20 - p.q; i++) await bekle();
    suren--;
    return sayfa([film(p.q + 1, { popularity: p.q % 3 })]);
  });
  const sonuc = await satiriCek(tmdb, satir({ sorgular: sorgulari(20) }), turAdlari);
  assert.equal(enFazla, 8);
  assert.deepEqual(sonuc.map((o) => o.tmdb), [3, 6, 9, 12, 15, 18, 2, 5, 8, 11, 14, 17, 20, 1, 4, 7, 10, 13, 16, 19]);
});

test("bir sorgu hata verirse satır reddeder ve yeni istek başlamaz", async () => {
  const tmdb = sahte(async (p) => {
    if (p.q === 0) throw new Error("HTTP 500");
    await bekle();
    return sayfa([film(p.q * 100 + p.page)], 30);
  });
  await assert.rejects(satiriCek(tmdb, satir({ sorgular: sorgulari(20) }), turAdlari), /HTTP 500/);
  const sayi = tmdb.cagrilar.length;
  for (let i = 0; i < 50; i++) await bekle();
  assert.equal(tmdb.cagrilar.length, sayi);
  assert.equal(sayi, 8);
});

test("enCok sorgu başınadır, birleşim yeniden kesilmez", async () => {
  const tmdb = sahte((p) => sayfa(dizi(p.q === "a" ? 100 : 200, 20)));
  const sonuc = await satiriCek(tmdb, satir({ enCok: 15, sorgular: [{ q: "a" }, { q: "b" }] }), turAdlari);
  assert.deepEqual(sonuc.map((o) => o.tmdb), [...dizi(100, 15), ...dizi(200, 15)].map((o) => o.id));
});

test("bolgeleriAl sağlayıcı numarasından ülke kodlarını kurar", async () => {
  const tmdb = sahte((p, yol) => ({
    results: [{ provider_id: yol.endsWith("movie") ? 8 : 9, display_priorities: { TR: 1, US: 2 } }],
  }));
  assert.deepEqual(await bolgeleriAl(tmdb), { movie: new Map([[8, ["TR", "US"]]]), series: new Map([[9, ["TR", "US"]]]) });
  assert.deepEqual(tmdb.cagrilar, [{ yol: "/watch/providers/movie" }, { yol: "/watch/providers/tv" }]);
});

test("bolgeleriAl yanıt yoksa ya da liste boşsa hata atar", async () => {
  for (const kotu of [null, {}, { results: [] }]) {
    await assert.rejects(bolgeleriAl(sahte(() => kotu)), /watch\/providers/);
  }
});

const konusuz = (tmdb, ek = {}) => ({ tmdb, type: "movie", dil: "ja", konu: null, ...ek });
const ceviri = (dil, overview) => ({ iso_639_1: dil, data: { overview } });

test("konulariTamamla özgün dili, yoksa ilk dolu konuyu yazar; 404 geçilir", async () => {
  const tmdb = sahte((p, yol) => ({
    "/movie/1/translations": { translations: [ceviri("de", "Almanca"), ceviri("ja", "Japonca")] },
    "/tv/2/translations": { translations: [ceviri("ja", " "), ceviri("fr", ""), ceviri("ko", "Korece"), ceviri("de", "x")] },
    "/movie/3/translations": null,
    "/movie/4/translations": { translations: [ceviri("ja", "söz ".repeat(200))] },
  })[yol]);
  const ogeler = [konusuz(1), konusuz(2, { type: "series" }), konusuz(3), konusuz(4), konusuz(1),
    konusuz(5, { konu: "Var" })];
  await konulariTamamla(tmdb, ogeler);
  assert.deepEqual(ogeler.slice(0, 3).map((o) => o.konu), ["Japonca", "Korece", null]);
  assert.ok(ogeler[3].konu.length <= 400 && ogeler[3].konu.endsWith("…"));
  assert.deepEqual([ogeler[4].konu, ogeler[5].konu], ["Japonca", "Var"]);
  assert.equal(tmdb.cagrilar.length, 4);
});

test("konulariTamamla 20 eşzamanlı yürür ve her 5000'de bildirir", async () => {
  let suren = 0;
  let enFazla = 0;
  const tmdb = sahte(async () => {
    enFazla = Math.max(enFazla, ++suren);
    await null;
    suren--;
    return { translations: [] };
  });
  const notlar = [];
  await konulariTamamla(tmdb, Array.from({ length: 5001 }, (_, i) => konusuz(i)), (n) => notlar.push(n));
  assert.equal(enFazla, 20);
  assert.deepEqual(notlar, ["Konular: 5000/5001"]);
});

test("ogeyeCevir sıralama alanları: tarih, puan, oy, yerli", () => {
  const al = (ek) => {
    const o = ogeyeCevir(film(1, ek), undefined, "movie", turAdlari);
    return [o.tarih, o.puan, o.oy, o.yerli];
  };
  assert.deepEqual(al({ vote_average: 7.5, vote_count: 12 }), ["2020-05-01", 7.5, 12, false]);
  assert.deepEqual(al({ release_date: "", original_language: "tr" }), [null, 0, 0, true]);
  assert.equal(al({ origin_country: ["DE", "TR"] })[3], true);
  assert.equal(al({ origin_country: ["DE"] })[3], false);
});

test("trendAl sırayı korur, yinelenende ilk sıra kalır, 100 sayfada ve 10 eşzamanlıda durur", async () => {
  let calisan = 0;
  let enCok = 0;
  const tmdb = sahte(async (p) => {
    enCok = Math.max(enCok, ++calisan);
    await new Promise((coz) => setImmediate(coz));
    calisan--;
    return sayfa([{ id: p.page }, { id: 1 }], 500);
  });
  const sonuc = await trendAl(tmdb, "series");
  assert.deepEqual([...sonuc], Array.from({ length: 100 }, (_, i) => [i + 1, i]));
  assert.equal(tmdb.cagrilar.length, 100);
  assert.deepEqual(tmdb.cagrilar[0], { yol: "/trending/tv/week", page: 1 });
  assert.equal(enCok, 10);
});

test("trendAl az sayfada durur, results'sız sayfada hata atar", async () => {
  const az = sahte((p) => sayfa([{ id: 10 * p.page }], 2));
  assert.deepEqual([...(await trendAl(az, "movie")).keys()], [10, 20]);
  assert.equal(az.cagrilar.length, 2);
  for (const kotu of [null, { total_pages: 3 }]) {
    const tmdb = sahte((p) => (p.page === 2 ? kotu : sayfa([{ id: 1 }], 3)));
    await assert.rejects(trendAl(tmdb, "movie"), /sayfa 2/);
  }
});
