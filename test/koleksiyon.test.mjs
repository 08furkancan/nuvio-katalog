import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { platformlar as ayarPlatformlar } from "../ayar/platformlar.mjs";
import { koleksiyonMetni, koleksiyonlariYap } from "../src/koleksiyon.mjs";
import { manifestYap } from "../src/yayin.mjs";

const platformlar = [
  { id: "netflix", ad: "Netflix", yerli: false },
  { id: "hulu", ad: "Hulu", yerli: false },
  { id: "exxen", ad: "Exxen", yerli: true },
];
const numaralar = { logo: { netflix: "/x.jpg" } };
const seriler = [
  { no: 1241, ad: "Harry Potter", afis: "https://image.tmdb.org/t/p/w500/hp.jpg" },
  { no: 10, ad: "Yıldız Savaşları", afis: "https://image.tmdb.org/t/p/w500/sw.jpg" },
];
const SITE = "https://ornek.test/katalog";
const yap = (ek = {}) => koleksiyonlariYap(platformlar, { numaralar, seriler, siteKoku: SITE, ...ek });

test("üç koleksiyon, sırayla: Popüler Platformlar, Yerli Platformlar, Film Serileri", () => {
  const k = yap();
  assert.deepEqual(k.map((x) => x.title), ["Popüler Platformlar", "Yerli Platformlar", "Film Serileri"]);
  assert.deepEqual(k.map((x) => x.id), ["populer-platformlar", "yerli-platformlar", "film-serileri"]);
  assert.deepEqual(k.map((x) => x.folders.map((f) => f.title)),
    [["Netflix", "Hulu"], ["Exxen"], ["Harry Potter", "Yıldız Savaşları"]]);
  for (const x of k) assert.deepEqual([x.pinToTop, x.viewMode, x.showAllTab], [true, "TABBED_GRID", false]);
});

test("kimlik ve başlıklar boş değil ve benzersiz", () => {
  const k = yap();
  const kartlar = k.flatMap((x) => x.folders);
  for (const x of [...k, ...kartlar]) assert.ok(x.id && x.title);
  for (const liste of [k.map((x) => x.id), k.map((x) => x.title), kartlar.map((x) => x.id)]) {
    assert.equal(new Set(liste).size, liste.length);
  }
  assert.equal(kartlar[0].id, "populer-platformlar-netflix");
});

test("platform kartında iki kaynak vardır: önce film, sonra dizi", () => {
  const satirlar = platformlar.flatMap((p) => ["movie", "series"].map((type) => ({ id: p.id, ad: p.ad, type })));
  const manifest = manifestYap(satirlar);
  for (const k of yap().slice(0, 2)) {
    for (const kart of k.folders) {
      const id = kart.id.slice(k.id.length + 1);
      assert.deepEqual(kart.sources, ["movie", "series"].map((type) =>
        ({ provider: "addon", addonId: manifest.id, type, catalogId: id })));
      for (const s of kart.sources) {
        assert.ok(manifest.catalogs.some((c) => c.type === s.type && c.id === s.catalogId));
      }
    }
  }
});

test("seri kartı eklentinin kendi seri kataloğuna bağlıdır", () => {
  const kart = yap()[2].folders[0];
  assert.deepEqual(kart, {
    id: "seri-1241",
    title: "Harry Potter",
    coverImageUrl: "https://image.tmdb.org/t/p/w342/hp.jpg",
    tileShape: "poster",
    sources: [{
      provider: "addon", addonId: "nuvio.katalog.tr", type: "movie", catalogId: "seri", genre: "1241",
    }],
  });
  const katalog = manifestYap([], seriler).catalogs[0];
  assert.equal(katalog.id, kart.sources[0].catalogId);
});

test("koleksiyon metni geçerli JSON'dur, girintisizdir, her koleksiyon ve kart ayrı satırdadır", () => {
  const koleksiyonlar = yap();
  const metin = koleksiyonMetni(koleksiyonlar);
  assert.deepEqual(JSON.parse(metin), koleksiyonlar);
  const satirlar = metin.split("\n");
  assert.equal(satirlar.filter((s) => s.includes('"folders":[')).length, 3);
  assert.equal(satirlar.filter((s) => s.includes('"tileShape"')).length, 5);
  assert.ok(satirlar.every((s) => !s.startsWith(" ")));
});

test("seri yoksa seri koleksiyonu yazılmaz", () => {
  for (const liste of [yap({ seriler: [] }), yap({ seriler: undefined })]) {
    assert.deepEqual(liste.map((x) => x.id), ["populer-platformlar", "yerli-platformlar"]);
  }
});

test("site kökü varsa kapak kendi resmimizdir, sondaki eğik çizgi atılır", () => {
  for (const siteKoku of [SITE, `${SITE}/`, `${SITE}//`]) {
    const [netflix, hulu] = yap({ siteKoku })[0].folders;
    assert.equal(netflix.coverImageUrl, `${SITE}/kart/netflix.jpg`);
    assert.equal(hulu.coverImageUrl, `${SITE}/kart/hulu.jpg`);
    assert.deepEqual([netflix.tileShape, netflix.hideTitle], ["landscape", false]);
  }
});

test("site kökü yoksa TMDB logosu, o da yoksa kapak alanı yazılmaz", () => {
  const [netflix, hulu] = yap({ siteKoku: undefined })[0].folders;
  assert.equal(netflix.coverImageUrl, "https://image.tmdb.org/t/p/w500/x.jpg");
  assert.equal("coverImageUrl" in hulu, false);
  assert.equal(hulu.hideTitle, false);
  assert.equal("coverImageUrl" in koleksiyonlariYap(platformlar, { numaralar: {} })[0].folders[0], false);
});

test("her platformun kart resmi vardır ve JPEG'dir", () => {
  for (const { id } of ayarPlatformlar) {
    const yol = new URL(`../ayar/kart/${id}.jpg`, import.meta.url);
    assert.ok(existsSync(yol), `ayar/kart/${id}.jpg yok`);
    assert.deepEqual([...readFileSync(yol).subarray(0, 3)], [0xff, 0xd8, 0xff], id);
  }
});

test("sıralama kaynakları: önce türsüz film ve dizi, sonra sekme sırasıyla film, dizi", () => {
  const siralamalar = new Map([["movie:netflix", ["Yeni", "Trend"]], ["series:netflix", ["Yeni"]], ["series:exxen", ["En iyi"]]]);
  const [populer, yerli] = yap({ siralamalar });
  const ozet = (kart) => kart.sources.map((s) => [s.type, s.catalogId, s.genre]);
  assert.deepEqual(ozet(populer.folders[0]), [
    ["movie", "netflix", undefined], ["series", "netflix", undefined],
    ["movie", "netflix", "Trend"], ["movie", "netflix", "Yeni"], ["series", "netflix", "Yeni"],
  ]);
  assert.deepEqual(populer.folders[1], yap()[0].folders[1]);
  assert.deepEqual(yerli.folders[0].sources.at(-1),
    { provider: "addon", addonId: "nuvio.katalog.tr", type: "series", catalogId: "exxen", genre: "En iyi" });
});

const meta = (no, ek = {}) => ({ id: `tt${no}`, poster: `p${no}`, background: `https://image.tmdb.org/t/p/w1280/${no}.jpg`, ...ek });
const kartKoleksiyonlari = [
  { id: "vitrin", title: "Vitrin", kartlar: [{ ad: "Haftanın Trendleri" }] },
  { id: "dunya", title: "Dünya Sineması", kartlar: [{ ad: "İran" }, { ad: "Boş" }, { ad: "Çin" }, { ad: "2020'ler" }] },
  { id: "temalar", title: "Temalar", kartlar: [{ ad: "Boş Tema" }] },
];
const kartMetalari = new Map([
  ["movie:Haftanın Trendleri", [meta(1)]],
  ["movie:İran", [meta(1)]], ["series:İran", [meta(2)]],
  ["series:Çin", [meta(1), meta(3)]],
  ["movie:2020'ler", [meta(1, { poster: "afis" })]],
]);

test("kart koleksiyonları: sıra, kaynaklar, slug, tekil kapak; boş kart ve koleksiyon yazılmaz", () => {
  const k = yap({ kartKoleksiyonlari, kartMetalari });
  assert.deepEqual(k.map((x) => x.id), ["vitrin", "populer-platformlar", "yerli-platformlar", "dunya", "film-serileri"]);
  const [iran, cin, yillar] = k[3].folders;
  assert.deepEqual([iran.id, cin.id, yillar.id], ["dunya-iran", "dunya-cin", "dunya-2020-ler"]);
  assert.deepEqual(iran.sources, ["movie", "series"].map((type) =>
    ({ provider: "addon", addonId: "nuvio.katalog.tr", type, catalogId: "kart", genre: "İran" })));
  assert.deepEqual([iran.tileShape, iran.hideTitle], ["landscape", false]);
  // Vitrin'de kullanılan arka plan başka koleksiyonda yine kapak olabilir.
  assert.equal(k[0].folders[0].coverImageUrl, "https://image.tmdb.org/t/p/w780/1.jpg");
  assert.equal(iran.coverImageUrl, "https://image.tmdb.org/t/p/w780/1.jpg");
  assert.equal(cin.coverImageUrl, "https://image.tmdb.org/t/p/w780/3.jpg");
  assert.equal(yillar.coverImageUrl, "afis");
});
