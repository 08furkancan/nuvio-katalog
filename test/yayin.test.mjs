import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { metaYap, manifestYap, satirYaz, seriYaz, siralamaYaz, MANIFEST_KIMLIGI } from "../src/yayin.mjs";

const satir = { id: "netflix", ad: "Netflix", type: "movie" };
const metalar = (n) => Array.from({ length: n }, (_, i) => ({ id: `tt${i}`, type: "movie", name: `F${i}`, poster: "p" }));
const satirlar81 = Array.from({ length: 81 }, (_, i) => ({ id: `satir-${i}`, ad: `Satır ${i}`, type: i % 2 ? "series" : "movie" }));

async function kokAc(t) {
  const kok = await mkdtemp(join(tmpdir(), "yayin-"));
  t.after(() => rm(kok, { recursive: true, force: true }));
  return kok;
}
const oku = async (kok, ...yol) => JSON.parse(await readFile(join(kok, "catalog", "movie", ...yol), "utf8"));
const yok = (kok, ...yol) => assert.rejects(access(join(kok, "catalog", "movie", ...yol)));

test("250 öğe: netflix.json 100, skip=100.json 100, skip=200.json 50, skip=250.json boş", async (t) => {
  const kok = await kokAc(t);
  const hepsi = metalar(250);
  await satirYaz(kok, satir, hepsi);
  const a = (await oku(kok, "netflix.json")).metas;
  const b = (await oku(kok, "netflix", "skip=100.json")).metas;
  const c = (await oku(kok, "netflix", "skip=200.json")).metas;
  assert.deepEqual([a.length, b.length, c.length], [100, 100, 50]);
  assert.deepEqual([...a, ...b, ...c], hepsi);
  assert.deepEqual(await oku(kok, "netflix", "skip=250.json"), { metas: [] });
});

test("tam 200 öğe: skip=200.json boş sayfadır", async (t) => {
  const kok = await kokAc(t);
  await satirYaz(kok, satir, metalar(200));
  assert.equal((await oku(kok, "netflix", "skip=100.json")).metas.length, 100);
  assert.deepEqual(await oku(kok, "netflix", "skip=200.json"), { metas: [] });
});

test("boş satır: ana dosya {\"metas\":[]} olur", async (t) => {
  const kok = await kokAc(t);
  await satirYaz(kok, satir, []);
  assert.equal(await readFile(join(kok, "catalog", "movie", "netflix.json"), "utf8"), '{"metas":[]}');
});

test("aynı satırın eski dosyaları temizlenir", async (t) => {
  const kok = await kokAc(t);
  await satirYaz(kok, satir, metalar(250));
  await satirYaz(kok, satir, metalar(50));
  assert.deepEqual(await oku(kok, "netflix", "skip=50.json"), { metas: [] });
  await yok(kok, "netflix", "skip=100.json");
  await yok(kok, "netflix", "skip=250.json");
  await satirYaz(kok, satir, []);
  await yok(kok, "netflix", "skip=50.json");
});

test("manifest 81 katalogu sırayla içerir, boş satır da durur", () => {
  const m = manifestYap(satirlar81);
  assert.equal(m.catalogs.length, 81);
  assert.deepEqual(m.catalogs.map((k) => [k.type, k.id, k.name]), satirlar81.map((s) => [s.type, s.id, s.ad]));
});

test("manifest: id nuvio.katalog.tr, resources [\"catalog\"], types [movie, series], idPrefixes [tt, tmdb:]", () => {
  const m = manifestYap(satirlar81);
  assert.equal(MANIFEST_KIMLIGI, "nuvio.katalog.tr");
  assert.equal(m.id, "nuvio.katalog.tr");
  assert.equal(m.version, "1.0.0");
  assert.equal(m.name, "Film ve Dizi Kataloğu");
  assert.deepEqual(m.resources, ["catalog"]);
  assert.deepEqual(m.types, ["movie", "series"]);
  assert.deepEqual(m.idPrefixes, ["tt", "tmdb:"]);
  assert.ok(m.description.includes("This product uses the TMDB API but is not endorsed or certified by TMDB."));
  assert.ok(m.description.includes("Platform verisi: JustWatch"));
});

test("her katalogda extra [{name:'skip'}] vardır", () => {
  for (const k of manifestYap(satirlar81).catalogs) {
    assert.deepEqual(k.extra, [{ name: "skip" }]);
    assert.deepEqual(Object.keys(k).sort(), ["extra", "id", "name", "type"]);
  }
});

test("metada imdbRating yoktur, boş alan yazılmaz", () => {
  const dolu = { tmdb: 603, type: "movie", ad: "Matrix", afis: "a", arka: "b", konu: "c", yil: 1999, turler: ["Aksiyon"], pop: 5, imdbRating: 8.7 };
  assert.deepEqual(metaYap(dolu, "tt0133093"), {
    id: "tt0133093", type: "movie", name: "Matrix", poster: "a",
    background: "b", description: "c", releaseInfo: "1999", genres: ["Aksiyon"],
  });
  const bos = { tmdb: 1, type: "series", ad: "X", afis: "a", arka: null, konu: "", yil: null, turler: [], pop: 0 };
  assert.deepEqual(metaYap(bos, "tmdb:1"), { id: "tmdb:1", type: "series", name: "X", poster: "a" });
});

test("seri: aynı içerikli iki dosya yazılır, sayfalama yoktur", async (t) => {
  const kok = await kokAc(t);
  const hepsi = metalar(150);
  await seriYaz(kok, 9, hepsi, { eski: true });
  assert.deepEqual(await oku(kok, "seri", "genre=9.json"), { metas: hepsi });
  assert.deepEqual(await oku(kok, "seri-9.json"), { metas: hepsi });
  assert.deepEqual(await oku(kok, "seri-9", "genre=Filmler.json"), { metas: hepsi });
  await yok(kok, "seri-9", "skip=100.json");
  await seriYaz(kok, 10, hepsi);
  assert.deepEqual(await oku(kok, "seri", "genre=10.json"), { metas: hepsi });
  await yok(kok, "seri-10.json");
});

test("manifest: seriler satırlardan sonra tek katalogdur, eskilerin kendi kataloğu da kalır", () => {
  const dokuz = { no: 9, ad: "Seri Dokuz" };
  const gizli = (id, name) => ({
    type: "movie", id, name, showInHome: false,
    extra: [{ name: "search", isRequired: true }, { name: "genre", isRequired: true }],
  });
  const m = manifestYap([satir], [dokuz, { no: 10, ad: "Seri On" }], [dokuz]);
  assert.deepEqual(m.catalogs.map((k) => k.id), ["netflix", "seri", "seri-9"]);
  assert.deepEqual(m.catalogs.slice(1), [gizli("seri", "Film Serileri"), gizli("seri-9", "Seri Dokuz")]);
  assert.deepEqual(manifestYap([satir], []).catalogs.map((k) => k.id), ["netflix"]);
});

test("sıralama: genre dosyaları sayfalanır, sonda boş sayfa vardır; boş listede tek boş dosya", async (t) => {
  const kok = await kokAc(t);
  const hepsi = metalar(150);
  await satirYaz(kok, satir, []);
  await siralamaYaz(kok, satir, "Yerli yeni", hepsi);
  await siralamaYaz(kok, satir, "Yabancı", []);
  const a = (await oku(kok, "netflix", "genre=Yerli yeni.json")).metas;
  const b = (await oku(kok, "netflix", "genre=Yerli yeni&skip=100.json")).metas;
  assert.deepEqual([a.length, b.length], [100, 50]);
  assert.deepEqual([...a, ...b], hepsi);
  assert.deepEqual(await oku(kok, "netflix", "genre=Yerli yeni&skip=150.json"), { metas: [] });
  assert.deepEqual(await oku(kok, "netflix", "genre=Yabancı.json"), { metas: [] });
  await yok(kok, "netflix", "genre=Yabancı&skip=0.json");
});

test("manifest: sıralaması olan satıra isteğe bağlı genre eklenir, boş dizi eklemez", () => {
  const [dolu, bos] = manifestYap([{ ...satir, siralamalar: ["Trend", "Yeni"] }, { ...satir, siralamalar: [] }]).catalogs;
  assert.deepEqual(dolu.extra, [{ name: "skip" }, { name: "genre", options: ["Trend", "Yeni"] }]);
  assert.deepEqual(bos.extra, [{ name: "skip" }]);
});

test("metaYap TMDB puanını bir ondalıklı metin yazar; az oyda ya da puansızsa alan yoktur", () => {
  const oge = { type: "movie", ad: "F", afis: "p", puan: 7.25, oy: 10 };
  assert.equal(metaYap(oge, "tt1").imdbRating, "7.3");
  assert.equal(metaYap({ ...oge, puan: 10 }, "tt1").imdbRating, "10.0");
  for (const ek of [{ oy: 9 }, { puan: 0 }, { oy: undefined, puan: undefined }]) {
    assert.ok(!("imdbRating" in metaYap({ ...oge, ...ek }, "tt1")));
  }
});

test("kart katalogları gizlidir, arama ve tür zorunludur", () => {
  const { catalogs } = manifestYap([], [], [], ["movie", "series"]);
  assert.deepEqual(catalogs.map((k) => [k.type, k.id, k.name, k.showInHome]),
    [["movie", "kart", "Filmler", false], ["series", "kart", "Diziler", false]]);
  assert.deepEqual(catalogs[0].extra, [{ name: "search", isRequired: true }, { name: "genre", isRequired: true }]);
});
