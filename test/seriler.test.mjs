import { test } from "node:test";
import assert from "node:assert/strict";
import { serileriCek } from "../src/seriler.mjs";

const BUGUN = "2027-01-01";
const parca = (id, release_date = "2001-01-01", ek = {}) => ({
  id, title: `Film ${id}`, original_title: `Film ${id}`, original_language: "en",
  overview: "Konu", poster_path: `/${id}.jpg`, release_date, popularity: 1, genre_ids: [], adult: false, ...ek,
});

function kur(seriler, { tr = seriler, en = seriler } = {}) {
  const cagrilar = [];
  const tmdb = {
    al: async (yol, { language }) => {
      cagrilar.push({ yol, language });
      const id = Number(yol.split("/")[2]);
      const parts = (language === "en-US" ? en : tr)[id];
      return parts ? { id, parts } : null;
    },
  };
  return { tmdb, cagrilar };
}
// Film numarası -> seri numarası.
const defter = (eslesme) => ({ seri: (id) => eslesme[id] ?? null });
const toplanan = (...ciftler) => ciftler.map(([tmdb, pop]) => ({ tmdb, pop }));
const cek = (secenek) => serileriCek({ turAdlari: new Map(), bugun: BUGUN, ...secenek });

test("seri filmleri yan yana ve çıkış tarihine göre", async () => {
  const { tmdb, cagrilar } = kur({
    10: [parca(2, "2005-01-01"), parca(1, "1999-01-01"), parca(3, BUGUN)],
    20: [parca(5, "2011-01-01"), parca(4, "2010-01-01")],
  });
  const sonuc = await cek({ tmdb, defter: defter({ 1: 10, 2: 10, 4: 20 }), filmler: toplanan([1, 5], [4, 9], [2, 1], [8, 50]) });
  assert.deepEqual(sonuc.map((o) => o.tmdb), [4, 5, 1, 2, 3]);
  assert.equal(sonuc[0].type, "movie");
  assert.deepEqual(cagrilar, [
    { yol: "/collection/20", language: "tr-TR" },
    { yol: "/collection/10", language: "tr-TR" },
  ]);
});

test("seriler en popüler filmine göre sıralanır, en çok 500 seri", async () => {
  const seriler = {};
  const eslesme = {};
  const ciftler = [];
  for (let s = 1; s <= 510; s++) {
    seriler[s] = [parca(s * 10, "2001-01-01"), parca(s * 10 + 1, "2002-01-01")];
    eslesme[s * 10] = s;
    ciftler.push([s * 10, s]);
  }
  const { tmdb, cagrilar } = kur(seriler);
  const sonuc = await cek({ tmdb, defter: defter(eslesme), filmler: toplanan(...ciftler) });
  assert.equal(sonuc.length, 1000);
  assert.deepEqual(sonuc.slice(0, 3).map((o) => o.tmdb), [5100, 5101, 5090]);
  assert.equal(cagrilar.length, 500);
});

test("çıkmış filmi 2'den az olan seri girmez", async () => {
  const { tmdb } = kur({
    1: [parca(11), parca(12, "2027-01-02"), parca(13, "")],
    2: [parca(21), parca(22, "2002-01-01", { adult: true }), parca(23, "2003-01-01", { poster_path: null })],
    4: [parca(41), parca(42, "2002-01-01"), parca(43, "2030-01-01")],
  });
  const eslesme = { 11: 1, 21: 2, 31: 3, 41: 4 };
  const sonuc = await cek({
    tmdb, defter: defter(eslesme), filmler: toplanan([11, 9], [21, 8], [31, 7], [41, 6]), enCokSeri: 1,
  });
  assert.deepEqual(sonuc.map((o) => o.tmdb), [41, 42]);
});

test("ad ve konu yedeği için en-US yalnızca gerekince istenir", async () => {
  const ja = { title: "千", original_title: "千", original_language: "ja" };
  const { tmdb, cagrilar } = kur({}, {
    tr: { 1: [parca(1, "2001-01-01", ja), parca(2, "2002-01-01", { overview: "" })] },
    en: { 1: [parca(1, "2001-01-01", { title: "Sen" }), parca(2, "2002-01-01", { overview: "Plot" })] },
  });
  const sonuc = await cek({ tmdb, defter: defter({ 1: 1 }), filmler: toplanan([1, 1]) });
  assert.deepEqual(sonuc.map((o) => [o.ad, o.konu]), [["Sen", "Konu"], ["Film 2", "Plot"]]);
  assert.deepEqual(cagrilar.map((c) => c.language), ["tr-TR", "en-US"]);
});
