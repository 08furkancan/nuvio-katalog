import { test } from "node:test";
import assert from "node:assert/strict";
import { koleksiyonlariYap } from "../src/koleksiyon.mjs";
import { manifestYap } from "../src/yayin.mjs";

const platformlar = [
  { id: "netflix", ad: "Netflix", yerli: false, bolgeler: ["TR"] },
  { id: "hulu", ad: "Hulu", yerli: false, bolgeler: ["US"] },
  { id: "exxen", ad: "Exxen", yerli: true, bolgeler: ["TR"] },
];
const numaralar = { logo: { netflix: "/x.jpg" } };
const yap = () => koleksiyonlariYap(platformlar, numaralar);

test("dört koleksiyon, sırayla: Yabancı Platformlar Film, Yabancı Platformlar Dizi, Yerli Platformlar Film, Yerli Platformlar Dizi", () => {
  const k = yap();
  assert.deepEqual(k.map((x) => x.title), ["Yabancı Platformlar Film", "Yabancı Platformlar Dizi", "Yerli Platformlar Film", "Yerli Platformlar Dizi"]);
  assert.deepEqual(k.map((x) => x.id), ["yabanci-film", "yabanci-dizi", "yerli-film", "yerli-dizi"]);
  assert.deepEqual(k.map((x) => x.folders.map((f) => f.title)), [["Netflix", "Hulu"], ["Netflix", "Hulu"], ["Exxen"], ["Exxen"]]);
  for (const x of k) assert.deepEqual([x.pinToTop, x.viewMode, x.showAllTab], [true, "TABBED_GRID", false]);
});

test("kimlik ve başlıklar boş değil ve benzersiz", () => {
  const k = yap();
  const kutular = k.flatMap((x) => x.folders);
  for (const x of [...k, ...kutular]) assert.ok(x.id && x.title);
  for (const liste of [k.map((x) => x.id), k.map((x) => x.title), kutular.map((x) => x.id)]) {
    assert.equal(new Set(liste).size, liste.length);
  }
  assert.equal(kutular[0].id, "yabanci-film-netflix");
});

test("her kutunun tek kaynağı manifestteki bir kataloga bağlıdır", () => {
  const satirlar = platformlar.flatMap((p) => ["movie", "series"].map((type) => ({ id: p.id, ad: p.ad, type })));
  const manifest = manifestYap(satirlar);
  for (const k of yap()) {
    for (const kutu of k.folders) {
      assert.equal(kutu.sources.length, 1);
      const [kaynak] = kutu.sources;
      assert.equal(kaynak.provider, "addon");
      assert.equal(kaynak.addonId, manifest.id);
      assert.equal(kaynak.type, k.id.endsWith("-film") ? "movie" : "series");
      assert.equal(kutu.id, `${k.id}-${kaynak.catalogId}`);
      assert.ok(manifest.catalogs.some((c) => c.type === kaynak.type && c.id === kaynak.catalogId));
    }
  }
});

test("logo varsa kapak adresi yazılır, yoksa alan hiç yazılmaz", () => {
  const [netflix, hulu] = yap()[0].folders;
  assert.equal(netflix.coverImageUrl, "https://image.tmdb.org/t/p/w500/x.jpg");
  assert.equal("coverImageUrl" in hulu, false);
  assert.deepEqual([netflix.tileShape, netflix.hideTitle], ["square", false]);
  assert.equal("coverImageUrl" in koleksiyonlariYap(platformlar, {})[0].folders[0], false);
});
