import { test } from "node:test";
import assert from "node:assert/strict";
import { SIRALAMALAR, sekmeler, siralamalariYap, trendleBaslat } from "../src/siralama.mjs";

const oge = (tmdb, ek = {}) => ({ tmdb, tarih: "2020-01-01", puan: 7, oy: 100, yerli: false, ...ek });
const yap = (ogeler, ek = {}) => siralamalariYap(ogeler, { trend: new Map(), bugun: "2027-01-01", ...ek });
const nolar = (liste) => liste.map((o) => o.tmdb);
const dizi = (n, ek) => Array.from({ length: n }, (_, i) => oge(i, ek?.(i)));

test("her ad her zaman vardır, girdi değişmez", () => {
  assert.deepEqual(SIRALAMALAR, ["Popüler", "Trend", "Yeni", "En iyi", "Yerli", "Yerli yeni", "Yabancı"]);
  assert.deepEqual(yap([]), Object.fromEntries(SIRALAMALAR.map((ad) => [ad, []])));
  const girdi = [oge(1, { tarih: "2001-01-01", puan: 1 }), oge(2)];
  const kopya = structuredClone(girdi);
  yap(girdi, { trend: new Map([[2, 0], [1, 1]]) });
  assert.deepEqual(girdi, kopya);
});

test("Trend trend sırasıyla, yalnız haritadakiler", () => {
  assert.deepEqual(nolar(yap([oge(1), oge(2), oge(3)], { trend: new Map([[3, 0], [9, 1], [1, 2]]) }).Trend), [3, 1]);
});

test("trendleBaslat: trendler başta, kalanlar girdi sırasında, kimse düşmez", () => {
  const trend = new Map([[3, 0], [9, 1], [2, 2]]);
  assert.deepEqual(nolar(trendleBaslat([oge(1), oge(2), oge(3), oge(4)], trend)), [3, 2, 1, 4]);
  assert.deepEqual(nolar(trendleBaslat([oge(1), oge(2)], new Map())), [1, 2]);
});

test("trendleBaslat: öne alınanlar verilen sırayla en başta; olmayan yok sayılır, kopya olmaz", () => {
  const ogeler = [oge(1), oge(2), oge(3), oge(4)];
  const trend = new Map([[3, 0], [2, 1]]);
  assert.deepEqual(nolar(trendleBaslat(ogeler, trend, [4, 99, 2, 4])), [4, 2, 3, 1]);
});

test("Yeni: tarihe göre azalan, gelecek ve tarihsiz yok, eşitlikte girdi sırası", () => {
  const ogeler = [
    oge(1, { tarih: "2020-01-01" }), oge(2, { tarih: "2027-01-02" }), oge(3, { tarih: null }),
    oge(4, { tarih: "2027-01-01" }), oge(5, { tarih: "2020-01-01" }),
  ];
  assert.deepEqual(nolar(yap(ogeler).Yeni), [4, 1, 5]);
});

test("Yeni yalnız ilk 2000 uygun içerikten seçer", () => {
  const ogeler = [oge("tarihsiz", { tarih: null }), ...dizi(2000), oge("gec", { tarih: "2026-01-01" })];
  assert.ok(!nolar(yap(ogeler).Yeni).includes("gec"));
  ogeler.splice(1, 1);
  assert.equal(yap(ogeler).Yeni[0].tmdb, "gec");
});

test("En iyi: az oylu elenir, ağırlıklı puana göre azalan", () => {
  const ogeler = [
    oge(1, { puan: 10, oy: 10 }), oge(2, { puan: 8, oy: 5000 }), oge(3, { puan: 10, oy: 9 }), oge(4, { puan: 5, oy: 1000 }),
  ];
  assert.deepEqual(nolar(yap(ogeler)["En iyi"]), [2, 1, 4]);
});

test("Yerli, Yerli yeni ve Yabancı", () => {
  const ogeler = [oge(1, { yerli: true, tarih: "2001-01-01" }), oge(2), oge(3, { yerli: true })];
  const sonuc = yap(ogeler);
  assert.deepEqual([nolar(sonuc.Yerli), nolar(sonuc["Yerli yeni"]), nolar(sonuc["Yabancı"])], [[1, 3], [3, 1], [2]]);
});

test("her liste en çok 500 öğedir", () => {
  const ogeler = dizi(1200, (i) => ({ yerli: i % 2 === 0 }));
  const sonuc = yap(ogeler, { trend: new Map(ogeler.map((o) => [o.tmdb, o.tmdb])) });
  for (const ad of SIRALAMALAR) assert.equal(sonuc[ad].length, 500, ad);
});

test("sekmeler: en az 10 içerik; yerli sekmeleri yalnız iki taraf da doluysa", () => {
  const listeler = (sayilar) => Object.fromEntries(SIRALAMALAR.map((ad) => [ad, dizi(sayilar[ad] ?? 10)]));
  assert.deepEqual(sekmeler(listeler({})), SIRALAMALAR);
  assert.deepEqual(sekmeler(listeler({ Trend: 9, "Yerli yeni": 9 })), ["Popüler", "Yeni", "En iyi", "Yerli", "Yabancı"]);
  assert.deepEqual(sekmeler(listeler({ Trend: 0 })), ["Yeni", "En iyi", "Yerli", "Yerli yeni", "Yabancı"]);
  assert.deepEqual(sekmeler(listeler({ "Yabancı": 9 })), ["Popüler", "Trend", "Yeni", "En iyi"]);
  assert.deepEqual(sekmeler(listeler({ Yerli: 9 })), ["Popüler", "Trend", "Yeni", "En iyi"]);
});
