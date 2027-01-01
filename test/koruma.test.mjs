import { test } from "node:test";
import assert from "node:assert/strict";
import { kararVer, oncekiYayin } from "../src/koruma.mjs";

const KOK = "https://ornek.test/katalog";
const meta = (n) => Array.from({ length: n }, (_, i) => ({ id: `tt${i}` }));

function sahteSite(dosyalar) {
  const cagrilar = [];
  const getir = async (adres) => {
    cagrilar.push(String(adres));
    const yol = String(adres).slice(KOK.length + 1);
    return Object.hasOwn(dosyalar, yol) ? Response.json(dosyalar[yol]) : new Response("yok", { status: 404 });
  };
  return { getir, cagrilar };
}

test("100 → 49 korunur, 100 → 50 kabul edilir", () => {
  const eski = { sayi: 100, kucukGece: 0 };
  assert.deepEqual(kararVer(49, eski), { koru: true, kayit: { sayi: 100, kucukGece: 1 } });
  assert.deepEqual(kararVer(50, eski), { koru: false, kayit: { sayi: 50, kucukGece: 0 } });
  assert.deepEqual(kararVer(7, undefined), { koru: false, kayit: { sayi: 7, kucukGece: 0 } });
  assert.deepEqual(kararVer(0, { sayi: 0, kucukGece: 0 }), { koru: false, kayit: { sayi: 0, kucukGece: 0 } });
});

test("üç gece üst üste küçük kalırsa üçüncü gece kabul edilir", () => {
  const bir = kararVer(10, { sayi: 100, kucukGece: 0 });
  assert.deepEqual(bir, { koru: true, kayit: { sayi: 100, kucukGece: 1 } });
  const iki = kararVer(10, bir.kayit);
  assert.deepEqual(iki, { koru: true, kayit: { sayi: 100, kucukGece: 2 } });
  assert.deepEqual(kararVer(10, iki.kayit), { koru: false, kayit: { sayi: 10, kucukGece: 0 } });
});

test("arada düzelirse sayaç sıfırlanır", () => {
  const bir = kararVer(10, { sayi: 100, kucukGece: 0 });
  const duzeldi = kararVer(90, bir.kayit);
  assert.deepEqual(duzeldi, { koru: false, kayit: { sayi: 90, kucukGece: 0 } });
  assert.deepEqual(kararVer(10, duzeldi.kayit), { koru: true, kayit: { sayi: 90, kucukGece: 1 } });
});

test("önceki satır bütün sayfalarından okunur, kimlik kayıtları siteden gelir", async () => {
  const hepsi = meta(250);
  const site = sahteSite({
    "durum/kimlikler.json": { "movie:1": { i: "tt1" } },
    "catalog/movie/netflix.json": { metas: hepsi.slice(0, 100) },
    "catalog/movie/netflix/skip=100.json": { metas: hepsi.slice(100, 200) },
    "catalog/movie/netflix/skip=200.json": { metas: hepsi.slice(200) },
    "catalog/movie/netflix/skip=250.json": { metas: [] },
  });
  const onceki = oncekiYayin({ kok: `${KOK}/`, yayinlandi: true, getir: site.getir });
  assert.deepEqual(await onceki.kimlikler(), { "movie:1": { i: "tt1" } });
  assert.deepEqual(await onceki.satir("movie", "netflix"), hepsi);
});

test("yayinlandi true iken site okunamazsa iş hata verir", async () => {
  const yanitlar = [
    async () => new Response("yok", { status: 404 }),
    async () => { throw new TypeError("fetch failed"); },
    async () => { throw new DOMException("süre doldu", "TimeoutError"); },
    async () => new Response("<html>", { status: 200 }),
    async () => Response.json(null),
  ];
  for (const getir of yanitlar) {
    const onceki = oncekiYayin({ kok: KOK, yayinlandi: true, getir });
    await assert.rejects(onceki.kimlikler(), /Önceki yayın okunamadı/);
    await assert.rejects(onceki.satir("movie", "netflix"), /Önceki yayın okunamadı/);
  }
  // Sonraki sayfa eksikse de yarım liste dönmez.
  const site = sahteSite({ "catalog/movie/netflix.json": { metas: meta(100) } });
  await assert.rejects(
    oncekiYayin({ kok: KOK, yayinlandi: true, getir: site.getir }).satir("movie", "netflix"), /skip=100/);
  assert.throws(() => oncekiYayin({ kok: undefined, yayinlandi: true, getir: site.getir }), /SITE_KOKU/);
});

test("yayinlandi false iken önceki yayın aranmaz", async () => {
  const site = sahteSite({});
  const onceki = oncekiYayin({ kok: undefined, yayinlandi: false, getir: site.getir });
  assert.deepEqual(await onceki.kimlikler(), {});
  assert.deepEqual(await onceki.satir("movie", "netflix"), []);
  assert.equal(site.cagrilar.length, 0);
});

test("sıralama sekmesi kodlanmış genre adreslerinden sonuna kadar okunur", async () => {
  const hepsi = meta(150);
  const site = sahteSite({
    "catalog/movie/netflix/genre=Yerli%20yeni.json": { metas: hepsi.slice(0, 100) },
    "catalog/movie/netflix/genre=Yerli%20yeni&skip=100.json": { metas: hepsi.slice(100) },
    "catalog/movie/netflix/genre=Yerli%20yeni&skip=150.json": { metas: [] },
    "catalog/movie/netflix/genre=Yabanc%C4%B1.json": { metas: [] },
  });
  const onceki = oncekiYayin({ kok: KOK, yayinlandi: true, getir: site.getir });
  assert.deepEqual(await onceki.satir("movie", "netflix", "Yerli yeni"), hepsi);
  assert.deepEqual(await onceki.satir("movie", "netflix", "Yabancı"), []);
  await assert.rejects(onceki.satir("movie", "netflix", "Trend"), /genre=Trend/);
});
