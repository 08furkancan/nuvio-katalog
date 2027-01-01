import { test } from "node:test";
import assert from "node:assert/strict";
import { tekPlatformaYerlestir } from "../src/yerlestir.mjs";
import { satiriCek } from "../src/cek.mjs";

const oge = (tmdb, pop = 10) => ({ tmdb, pop });
const bilgi = (ulke, { tr = false, kendi = false, studyo = false } = {}) => ({ kendi, tr, studyo, ulke });
const liste = (kayitlar, type = "series") => ({
  type, ulkeSayisi: 100,
  ogeler: kayitlar.map(([no, , pop]) => oge(no, pop)),
  kapsam: new Map(kayitlar.map(([no, b]) => [no, b])),
});
const yerlestir = (...listeler) => tekPlatformaYerlestir(listeler).map((l) => l.map((o) => o.tmdb));

test("kendi yapımı, Türkiye'den ve ülke sayısından önce gelir", () => {
  assert.deepEqual(yerlestir(liste([[1, bilgi(90, { tr: true })]]), liste([[1, bilgi(0, { kendi: true })]])), [[], [1]]);
});

test("Türkiye'de olan platform, daha çok ülkede olandan önce gelir", () => {
  assert.deepEqual(yerlestir(liste([[1, bilgi(90)]]), liste([[1, bilgi(2, { tr: true })]])), [[], [1]]);
});

test("Türkiye'de birden çok platformdaysa ya da hiç yoksa en çok ülkede sunan kazanır, eşitlikte ilk platform", () => {
  const tr = { tr: true };
  assert.deepEqual(
    yerlestir(
      liste([[1, bilgi(43, tr)], [2, bilgi(5)], [3, bilgi(7)]]),
      liste([[1, bilgi(80, tr)], [2, bilgi(9)], [3, bilgi(7)]]),
    ),
    [[3], [1, 2]],
  );
});

test("Türkiye'de birden çok platformdaki filmi stüdyosunun platformu alır; kendi yapımı yine önce gelir", () => {
  const tr = { tr: true };
  const studyo = { tr: true, studyo: true };
  assert.deepEqual(
    yerlestir(
      liste([[1, bilgi(124, tr)], [2, bilgi(0, { kendi: true })]], "movie"),
      liste([[1, bilgi(83, studyo)], [2, bilgi(83, studyo)]], "movie"),
    ),
    [[2], [1]],
  );
});

test("film ve dizi numaraları karışmaz", () => {
  assert.deepEqual(yerlestir(liste([[1, bilgi(1)]], "movie"), liste([[1, bilgi(9)]], "series")), [[1], [1]]);
});

test("sıra popülerliktir; yurt dışında az ülkede olan geriye düşer", () => {
  assert.deepEqual(
    yerlestir(liste([[1, bilgi(10), 100], [2, bilgi(1, { tr: true }), 50], [3, bilgi(100), 60]])),
    [[3, 2, 1]],
  );
});

test("satiriCek stüdyo filmini işaretler ama listeye öğe katmaz", async () => {
  const ham = (id) => ({ id, title: `F${id}`, overview: "k", poster_path: "/a", original_language: "en", popularity: id });
  const tmdb = { al: async (yol, p) => ({ total_pages: 1, results: (p.with_companies ? [1, 9] : [1, 2]).map(ham) }) };
  const kapsam = new Map();
  const ogeler = await satiriCek(tmdb, {
    type: "movie", enCok: null, sorgular: [{ watch_region: "TR" }],
    studyo: { watch_region: "TR", with_companies: "174" },
  }, new Map(), new Map(), kapsam);
  assert.deepEqual(ogeler.map((o) => o.tmdb), [2, 1]);
  assert.deepEqual([1, 2, 9].map((no) => kapsam.get(no)),
    [bilgi(1, { tr: true, studyo: true }), bilgi(1, { tr: true }), undefined]);
});

test("satiriCek ülke sayısını, Türkiye'yi ve kendi yapımını yazar", async () => {
  const ham = (id) => ({ id, title: `F${id}`, overview: "k", poster_path: "/a", original_language: "en", popularity: id });
  const tmdb = { al: async (yol, p) => ({
    total_pages: 1,
    results: (p.with_companies ? [3] : p.watch_region === "TR" ? [1, 2] : [1, 3]).map(ham),
  }) };
  const kapsam = new Map();
  await satiriCek(tmdb, {
    type: "movie", enCok: null,
    sorgular: [{ watch_region: "TR" }, { watch_region: "US" }, { with_companies: "9" }],
  }, new Map(), new Map(), kapsam);
  assert.deepEqual([1, 2, 3].map((no) => kapsam.get(no)),
    [bilgi(2, { tr: true }), bilgi(1, { tr: true }), bilgi(1, { kendi: true })]);
});
