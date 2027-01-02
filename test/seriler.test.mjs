import { test } from "node:test";
import assert from "node:assert/strict";
import { serileriCek } from "../src/seriler.mjs";

const BUGUN = "2027-01-01";
const AFIS = "https://image.tmdb.org/t/p/w500";
const parca = (id, ek = {}) => ({
  id, title: `Film ${id}`, original_title: `Film ${id}`, original_language: "en", overview: "Konu",
  poster_path: `/${id}.jpg`, release_date: "2001-01-01", popularity: 1, genre_ids: [], adult: false,
  vote_count: 5000, vote_average: 7, ...ek,
});
// Varsayılan olarak ölçütü geçen seri: 3 film, 15000 oy, 7 puan.
const oylu = (no, vote_count, ek = {}, adet = 3) => seri(no, {
  parts: Array.from({ length: adet }, (_, i) => parca(no * 10 + i + 1, { vote_count, ...ek })),
});
const seri = (no, ek = {}) => ({
  name: `Seri ${no}`, poster_path: `/s${no}.jpg`,
  parts: [1, 2, 3].map((i) => parca(no * 10 + i)), ...ek,
});

function kur(tr, en = {}) {
  const cagrilar = [];
  const tmdb = {
    al: async (yol, { language }) => {
      cagrilar.push({ yol, language });
      const id = Number(yol.split("/")[2]);
      const yanit = (language === "en-US" ? en : tr)[id];
      return yanit ? { id, ...yanit } : null;
    },
  };
  return { tmdb, cagrilar };
}
// Her serinin bir filmi toplanmış sayılır; film numarası = seri numarası, popülerlik sırayla azalır.
async function cek(tr, { en, nolar = Object.keys(tr).map(Number), ...ek } = {}) {
  const { tmdb, cagrilar } = kur(tr, en);
  const sonuc = await serileriCek({
    tmdb, bugun: BUGUN, turAdlari: new Map(), defter: { seri: (id) => (id > 0 ? id : null) },
    filmler: nolar.map((no, i) => ({ tmdb: no, pop: 100000 - i })), ...ek,
  });
  return { sonuc, cagrilar };
}
const nolar = (sonuc) => sonuc.map((s) => s.no);

test("kart numara, ad ve seri afişinden oluşur; seri afişi yoksa ilk sayılan filmin afişi", async () => {
  const { sonuc, cagrilar } = await cek({
    1: seri(1),
    2: seri(2, {
      poster_path: null,
      parts: [parca(23, { release_date: "2005-01-01" }), parca(22, { release_date: "2003-01-01" }),
        parca(21, { release_date: "1999-01-01", poster_path: null }), parca(24, { release_date: "2007-01-01" })],
    }),
  });
  assert.deepEqual(sonuc.map(({ filmler, ...kart }) => kart), [
    { no: 1, ad: "Seri 1", afis: `${AFIS}/s1.jpg`, secili: true },
    { no: 2, ad: "Seri 2", afis: `${AFIS}/22.jpg`, secili: true },
  ]);
  assert.deepEqual(cagrilar, [
    { yol: "/collection/1", language: "tr-TR" },
    { yol: "/collection/2", language: "tr-TR" },
  ]);
});

test("filmler çıkış sırasıyla, aynı günde numara sırasıyla gelir", async () => {
  const parts = [parca(3, { release_date: "2005-01-01" }), parca(2, { release_date: "1999-01-01" }),
    parca(1, { release_date: "2005-01-01" }), parca(4, { release_date: BUGUN })];
  const [{ filmler }] = (await cek({ 1: seri(1, { parts }) })).sonuc;
  assert.deepEqual(filmler.map((f) => f.tmdb), [2, 1, 3, 4]);
  assert.deepEqual([filmler[0].type, filmler[0].ad, filmler[0].yil], ["movie", "Film 2", 1999]);
});

test("film adı ve konu yedeği ile seri adı tek en-US isteğiyle gelir", async () => {
  const ja = { title: "千", original_title: "千", original_language: "ja" };
  const { sonuc, cagrilar } = await cek(
    { 1: seri(1, { name: "千と千尋", parts: [parca(1, ja), parca(2, { overview: "" }), parca(3)] }) },
    { en: { 1: { name: "Spirited Collection", parts: [parca(1, { title: "Sen" }), parca(2, { overview: "Plot" })] } } },
  );
  assert.equal(sonuc[0].ad, "Spirited");
  assert.deepEqual(sonuc[0].filmler.map((f) => [f.ad, f.konu]), [["Sen", "Konu"], ["Film 2", "Plot"], ["Film 3", "Konu"]]);
  assert.deepEqual(cagrilar.map((c) => c.language), ["tr-TR", "en-US"]);
});

test("ölçüt sınırları: 2 film ve 1000 oy dahil, puan sınırı yoktur", async () => {
  const oylar = (...o) => o.map((vote_count, i) => parca(i + 1, { vote_count, vote_average: 2 }));
  const { sonuc } = await cek({
    1: seri(1, { parts: oylar(500, 500) }),
    2: seri(2, { parts: oylar(500, 499) }),
    3: seri(3, { parts: oylar(90000) }),
  });
  assert.deepEqual(nolar(sonuc), [1]);
});

test("yerli seride (yarıdan fazlası Türkçe) 10 oy yeter", async () => {
  const oylar = (diller, o) => diller.map((original_language, i) => parca(i + 1, { original_language, vote_count: o[i] }));
  const { sonuc } = await cek({
    1: seri(1, { parts: oylar(["tr", "tr"], [5, 5]) }),
    2: seri(2, { parts: oylar(["tr", "tr"], [5, 4]) }),
    3: seri(3, { parts: oylar(["tr", "en"], [500, 499]) }),
    4: seri(4, { parts: oylar(["tr", "tr", "en"], [4, 3, 3]) }),
  });
  assert.deepEqual(nolar(sonuc).sort(), [1, 4]);
});

test("yetişkin, afişsiz, tarihsiz ve çıkmamış film sayılmaz", async () => {
  const disi = [
    { adult: true }, { poster_path: null }, { release_date: "" }, { release_date: "2027-01-02" },
  ];
  const tr = Object.fromEntries(disi.map((ek, i) => [i + 1,
    seri(i + 1, { parts: [parca(1), parca(3, { ...ek, vote_count: 90000 })] })]));
  tr[9] = seri(9, { parts: [parca(91), parca(92), parca(93, { release_date: BUGUN })] });
  assert.deepEqual(nolar((await cek(tr)).sonuc), [9]);
});

test("sıra ağırlıklı puana göre; eşitlikte toplam oy azalan, sonra numara artan; tavan yoktur", async () => {
  const tr = {
    1: oylu(1, 400, { vote_average: 10 }),
    2: oylu(2, 9000, { vote_average: 8 }),
    // Ağırlık film başına oydur: çok filmli seri toplam oyla öne geçmez.
    3: oylu(3, 1500, { vote_average: 8 }, 30),
    // Puanı tam ortalama olanlar eşittir.
    6: oylu(6, 5000, { vote_average: 6.5 }),
    5: oylu(5, 5000, { vote_average: 6.5 }),
    4: oylu(4, 9000, { vote_average: 6.5 }),
    7: oylu(7, 9000, { vote_average: 5 }),
  };
  assert.deepEqual(nolar((await cek(tr)).sonuc), [2, 3, 1, 4, 5, 6, 7]);
  const cok = Object.fromEntries(Array.from({ length: 105 }, (_, i) => [i + 1, seri(i + 1)]));
  assert.equal((await cek(cok)).sonuc.length, 105);
});

test("oyu olmayan sabit seri sıralamayı bozmaz: ortalama puanla yerleşir", async () => {
  const tr = { 1: oylu(1, 5000, { vote_average: 5 }), 2: oylu(2, 0), 3: oylu(3, 5000, { vote_average: 8 }) };
  assert.deepEqual(nolar((await cek(tr, { sabit: [2] })).sonuc), [3, 2, 1]);
});

test("liste numaraları filmlerden bağımsız adaydır; alt seri numarası ana seriye dönüşür", async () => {
  const tr = { 1: seri(1), 2: seri(2), 3: seri(3), 4: seri(4) };
  const ekler = new Map([[3, { seriler: [4] }]]);
  const { sonuc, cagrilar } = await cek(tr, { nolar: [1], enCokAday: 1, liste: [2, 4, 1, 8], ekler });
  assert.deepEqual(sonuc.map((s) => [s.no, s.secili, s.filmler.length]), [[3, true, 6], [1, true, 3], [2, true, 3]]);
  assert.deepEqual(cagrilar.map((c) => c.yol), [1, 2, 3, 4, 8].map((no) => `/collection/${no}`));
});

test("aynı ada düşen kartlara ilk filmin yılı eklenir; seçilmeyen kopya kıyasa girmez", async () => {
  const yilli = (no, name, yil) => seri(no, {
    name, parts: [parca(no * 10 + 1, { release_date: `${yil}-01-01` }), parca(no * 10 + 2, { release_date: "2020-01-01" })],
  });
  const { sonuc } = await cek({
    1: yilli(1, "Çığlık Koleksiyonu", 1996),
    2: yilli(2, "ÇIĞLIK", 1981),
    3: yilli(3, "Testere", 2004),
    4: seri(4, { name: "Testere", parts: [parca(41)] }),
  }, { sabit: [4] });
  assert.deepEqual(Object.fromEntries(sonuc.map((s) => [s.no, s.ad])),
    { 1: "Çığlık (1996)", 2: "ÇIĞLIK (1981)", 3: "Testere", 4: "Testere" });
});

test("adaylar popülerlik sırasıyla, en çok enCokAday tanesi çekilir; bulunamayan atlanır", async () => {
  const { sonuc, cagrilar } = await cek({ 1: seri(1), 2: seri(2), 3: seri(3) }, { nolar: [7, 3, 1, 2], enCokAday: 3 });
  assert.deepEqual(cagrilar.map((c) => c.yol), ["/collection/7", "/collection/3", "/collection/1"]);
  assert.deepEqual(nolar(sonuc), [1, 3]);
});

test("sabit seri ölçütü geçmese, aday olmasa da döner ama seçilmez; filmi yoksa atlanır", async () => {
  const tr = { 1: seri(1), 2: seri(2, { parts: [parca(21)] }), 3: seri(3, { parts: [] }) };
  const { sonuc, cagrilar } = await cek(tr, { nolar: [1], sabit: [1, 2, 3, 4] });
  assert.deepEqual(sonuc.map((s) => [s.no, s.secili, s.filmler.length]), [[1, true, 3], [2, false, 1]]);
  assert.deepEqual(cagrilar.map((c) => c.yol), [1, 2, 3, 4].map((no) => `/collection/${no}`));
});

test("addaki seri ekleri temizlenir", async () => {
  const ornekler = [
    ["Harry Potter Koleksiyonu", "Harry Potter"],
    ["Örümcek Adam (Yenilmezler) [Seri]", "Örümcek Adam (Yenilmezler)"],
    ["Alien (seri)", "Alien"],
    ["Rocky KOLEKSİYON", "Rocky"],
    ["Testere SERİSİ", "Testere"],
    ["John Wick Collection", "John Wick"],
    ["Matrix [Koleksiyon]", "Matrix"],
    ["Yüzüklerin Efendisi - Serisi", "Yüzüklerin Efendisi"],
    ["Avatar: Koleksiyonu", "Avatar"],
    ["[Seri]", "[Seri]"],
    ["Kolpaçino Film Serisi", "Kolpaçino"],
    ["Sissi Filmreihe", "Sissi"],
    ["Winnetou Kollektion", "Winnetou"],
    ["Alacakaranlık - Saga", "Alacakaranlık"],
    ["Predator – Saga", "Predator"],
    ["Infinity Saga", "Infinity"],
    ["Recep İvedik Seri", "Recep İvedik"],
    ["Bad Boys Film Series", "Bad Boys"],
    ["Shrek [Animasyon-Seri]", "Shrek (Animasyon)"],
    ["Mumya (Yeni Seri)", "Mumya (Yeni Seri)"],
    ["Hobbit Üçlemesi", "Hobbit Üçlemesi"],
  ];
  const tr = Object.fromEntries(ornekler.map(([name], i) => [i + 101, seri(i + 101, { name })]));
  const { sonuc } = await cek(tr);
  assert.deepEqual(sonuc.map((s) => s.ad), ornekler.map(([, ad]) => ad));
});

test("Latin olmayan ad için yalnız ölçütü geçen seride en-US istenir; o da yoksa ham ad", async () => {
  const ja = "ドラゴンボールZシリーズ";
  const { sonuc, cagrilar } = await cek({
    1: seri(1, { name: ja }),
    2: seri(2, { name: "千と千尋" }),
    3: seri(3, { name: ja, parts: [parca(31)] }),
  }, { en: { 1: { name: "Dragon Ball Z Collection" } } });
  assert.deepEqual(sonuc.map((s) => s.ad), ["Dragon Ball Z", "千と千尋"]);
  assert.deepEqual(cagrilar.filter((c) => c.language === "en-US").map((c) => c.yol),
    ["/collection/1", "/collection/2"]);
});

test("ek seri ve filmler ana seriye çıkış sırasıyla, birer kez katılır; parçanın ayrı kartı seçilmez", async () => {
  const tr = {
    1: seri(1), 2: seri(2, { parts: [parca(21, { release_date: "1999-01-01" }), parca(11)] }),
    90: { ...parca(90, { release_date: "2005-01-01" }), genres: [{ id: 28, name: "Aksiyon" }] },
  };
  const ekler = new Map([[1, { ad: "Birleşik", seriler: [2], filmler: [90, 91] }]]);
  const { sonuc } = await cek(tr, { nolar: [2], ekler });
  assert.deepEqual(sonuc.map((s) => [s.no, s.ad, s.secili]), [[1, "Birleşik", true]]);
  const beklenen = (await cek({ 1: { ...seri(1), parts: [21, 11, 12, 13, 90].map((id, i) =>
    parca(id, { release_date: `200${i}-01-01` })) } })).sonuc[0].filmler.map((f) => f.tmdb);
  assert.deepEqual(sonuc[0].filmler.map((f) => f.tmdb), beklenen);
});

test("daha önce yayınlanmış parça kartı bütün seriyi gösterir ama seçilmez", async () => {
  const ekler = new Map([[1, { seriler: [2] }]]);
  const { sonuc } = await cek({ 1: seri(1), 2: seri(2) }, { nolar: [1], sabit: [2], ekler });
  assert.deepEqual(sonuc.map((s) => [s.no, s.secili, s.filmler.length]), [[1, true, 6], [2, false, 6]]);
  assert.deepEqual(sonuc[1].filmler, sonuc[0].filmler);
});
