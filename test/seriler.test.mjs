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

test("ölçüt sınırları: 3 film, 10000 oy ve 6.5 puan dahil", async () => {
  const uc = (oylar, puanlar) => oylar.map((vote_count, i) => parca(i + 1, { vote_count, vote_average: puanlar[i] }));
  const { sonuc } = await cek({
    1: seri(1, { parts: uc([4000, 3000, 3000], [6.5, 6.5, 6.5]) }),
    2: seri(2, { parts: uc([4000, 3000, 2999], [9, 9, 9]) }),
    3: seri(3, { parts: uc([4000, 3000, 3000], [6.4, 6.5, 6.5]) }),
    4: seri(4, { parts: [parca(41, { vote_count: 20000 }), parca(42, { vote_count: 20000 })] }),
    // Ağırlıklı ortalama: düz ortalama 6'dır, oy ağırlığıyla 7.7.
    5: seri(5, { parts: uc([18000, 1000, 1000], [8, 5, 5]) }),
  });
  assert.deepEqual(nolar(sonuc), [5, 1]);
});

test("yetişkin, afişsiz, tarihsiz ve çıkmamış film sayılmaz", async () => {
  const disi = [
    { adult: true }, { poster_path: null }, { release_date: "" }, { release_date: "2027-01-02" },
  ];
  const tr = Object.fromEntries(disi.map((ek, i) => [i + 1,
    seri(i + 1, { parts: [parca(1), parca(2), parca(3, { ...ek, vote_count: 90000 })] })]));
  tr[9] = seri(9, { parts: [parca(91), parca(92), parca(93, { release_date: BUGUN })] });
  assert.deepEqual(nolar((await cek(tr)).sonuc), [9]);
});

test("sıra toplam oya göre azalan, eşitlikte numara artan; en çok enCokSeri seçilir", async () => {
  const oylu = (no, vote_count) => seri(no, { parts: [1, 2, 3].map((i) => parca(no * 10 + i, { vote_count })) });
  const tr = { 3: oylu(3, 5000), 1: oylu(1, 5000), 2: oylu(2, 9000) };
  assert.deepEqual(nolar((await cek(tr, { nolar: [3, 1, 2] })).sonuc), [2, 1, 3]);
  assert.deepEqual(nolar((await cek(tr, { enCokSeri: 2 })).sonuc), [2, 1]);
  const cok = Object.fromEntries(Array.from({ length: 105 }, (_, i) => [i + 1, seri(i + 1)]));
  assert.equal((await cek(cok)).sonuc.length, 30);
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

test("tavan dışında kalan sabit seri döner ama seçilmez", async () => {
  const { sonuc } = await cek({ 1: seri(1), 2: seri(2) }, { enCokSeri: 1, sabit: [2] });
  assert.deepEqual(sonuc.map((s) => [s.no, s.secili]), [[1, true], [2, false]]);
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
