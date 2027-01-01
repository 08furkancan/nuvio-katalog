import { test } from "node:test";
import assert from "node:assert/strict";
import { kimlikDefteri } from "../src/kimlik.mjs";

const BUGUN = "2027-01-01";
const gunOnce = (n) => new Date(Date.parse(BUGUN) - n * 86400000).toISOString().slice(0, 10);
const film = (tmdb) => ({ tmdb, type: "movie" });
const dizi = (tmdb) => ({ tmdb, type: "series" });

function sahteTmdb(yanit = () => ({ imdb_id: "tt0133093", belongs_to_collection: { id: 2344 } })) {
  const cagrilar = [];
  return { cagrilar, al: async (yol) => { cagrilar.push(yol); return yanit(yol); } };
}
function sahteGetir(yanit = () => Response.json({ meta: { id: "tt0133093" } })) {
  const cagrilar = [];
  const getir = async (adres, secenek) => { cagrilar.push(String(adres)); return yanit(adres, secenek); };
  return Object.assign(getir, { cagrilar });
}
const defterAc = (ek = {}) => kimlikDefteri({ tmdb: sahteTmdb(), getir: sahteGetir(), bugun: BUGUN, ...ek });

test("film /movie/{id} ile sorulur: imdb_id ve seri tek istekte gelir", async () => {
  const tmdb = sahteTmdb();
  const defter = defterAc({ tmdb });
  const sonuc = await defter.coz([film(603)], { yerli: false });
  assert.deepEqual([...sonuc], [["movie:603", "tt0133093"]]);
  assert.equal(defter.seri(603), 2344);
  assert.deepEqual(tmdb.cagrilar, ["/movie/603"]);
  assert.deepEqual(defter.disaAktar(), { "movie:603": { i: "tt0133093", s: 2344, g: BUGUN } });
});

test("dizi /tv/{id}/external_ids ile sorulur", async () => {
  const tmdb = sahteTmdb(() => ({ imdb_id: "tt0944947" }));
  const sonuc = await defterAc({ tmdb }).coz([dizi(1399)], { yerli: false });
  assert.equal(sonuc.get("series:1399"), "tt0944947");
  assert.deepEqual(tmdb.cagrilar, ["/tv/1399/external_ids"]);
});

test("tt yoksa tmdb:{id} döner", async () => {
  for (const imdb_id of [null, "", "nm123", "tt12x"]) {
    const defter = defterAc({ tmdb: sahteTmdb(() => ({ imdb_id })) });
    assert.equal((await defter.coz([film(5)], { yerli: true })).get("movie:5"), "tmdb:5");
    assert.equal(defter.disaAktar()["movie:5"].i, null);
  }
});

test("kayıttaki taze kimlik yeniden sorulmaz", async () => {
  const tmdb = sahteTmdb();
  const eski = { "movie:1": { i: "tt1", s: 7, g: gunOnce(1) } };
  const defter = defterAc({ tmdb, eski });
  assert.equal((await defter.coz([film(1)], { yerli: false })).get("movie:1"), "tt1");
  assert.equal(defter.seri(1), 7);
  assert.equal(tmdb.cagrilar.length, 0);
});

test("aynı öğe aynı gece ikinci kez sorulmaz", async () => {
  const tmdb = sahteTmdb();
  const getir = sahteGetir(() => new Response("", { status: 503 }));
  const defter = defterAc({ tmdb, getir });
  await Promise.all([defter.coz([film(1), film(1)], { yerli: true }), defter.coz([film(1)], { yerli: true })]);
  await defter.coz([film(1)], { yerli: true });
  assert.equal(tmdb.cagrilar.length, 1);
  assert.equal(getir.cagrilar.length, 1);
});

test("tt'si boş kayıt 30 gün, dolu kayıt 90 gün sonra yeniden sorulur", async () => {
  const tmdb = sahteTmdb();
  const eski = {
    "movie:1": { i: null, s: null, g: gunOnce(29) },
    "movie:2": { i: null, s: null, g: gunOnce(30) },
    "movie:3": { i: "tt3", s: null, g: gunOnce(89) },
    "movie:4": { i: "tt4", s: null, g: gunOnce(90) },
  };
  await defterAc({ tmdb, eski }).coz([1, 2, 3, 4].map(film), { yerli: false });
  assert.deepEqual(tmdb.cagrilar.sort(), ["/movie/2", "/movie/4"]);
});

test("yerli içerik Cinemeta'da yoksa tmdb: olur", async () => {
  const yanitlar = [
    () => new Response("yok", { status: 404 }),
    () => Response.json({ meta: {} }),
    () => Response.json({}),
  ];
  for (const yanit of yanitlar) {
    const getir = sahteGetir(yanit);
    const defter = defterAc({ getir });
    assert.equal((await defter.coz([film(603)], { yerli: true })).get("movie:603"), "tmdb:603");
    assert.equal(defter.disaAktar()["movie:603"].c, false);
    // Yabancı satırda da aynı kimlik.
    assert.equal((await defter.coz([film(603)], { yerli: false })).get("movie:603"), "tmdb:603");
    assert.deepEqual(getir.cagrilar, ["https://v3-cinemeta.strem.io/meta/movie/tt0133093.json"]);
  }
});

test("Cinemeta'da bulunan yerli içerikte tt kalır, yabancı satır Cinemeta'ya sormaz", async () => {
  const getir = sahteGetir();
  const defter = defterAc({ getir });
  await defter.coz([dizi(1)], { yerli: false });
  assert.equal(getir.cagrilar.length, 0);
  assert.equal((await defter.coz([dizi(1)], { yerli: true })).get("series:1"), "tt0133093");
  assert.equal(defter.disaAktar()["series:1"].c, true);
  assert.deepEqual(getir.cagrilar, ["https://v3-cinemeta.strem.io/meta/series/tt0133093.json"]);
});

test("Cinemeta sonucu kayıtla aynı süre geçerlidir", async () => {
  const getir = sahteGetir();
  const eski = {
    "movie:1": { i: "tt1", s: null, c: false, g: gunOnce(89) },
    "movie:2": { i: "tt2", s: null, c: false, g: gunOnce(90) },
  };
  const defter = defterAc({ getir, eski });
  const sonuc = await defter.coz([film(1), film(2)], { yerli: true });
  assert.equal(sonuc.get("movie:1"), "tmdb:1");
  assert.equal(sonuc.get("movie:2"), "tt0133093");
  assert.equal(getir.cagrilar.length, 1);
});

test("Cinemeta'ya ulaşılamazsa tt korunur ve sonuç kaydedilmez", async () => {
  const yanitlar = [
    () => { throw new TypeError("ağ"); },
    () => new Response("", { status: 500 }),
    () => new Response("", { status: 429 }),
    () => new Response("<html>", { status: 200 }),
  ];
  for (const yanit of yanitlar) {
    let sinyal;
    const defter = defterAc({ getir: sahteGetir((a, s) => { sinyal = s.signal; return yanit(); }) });
    assert.equal((await defter.coz([film(603)], { yerli: true })).get("movie:603"), "tt0133093");
    assert.equal("c" in defter.disaAktar()["movie:603"], false);
    assert.ok(sinyal instanceof AbortSignal);
  }
});

test("silinmiş film (null) işi durdurmaz, tmdb: döner", async () => {
  const tmdb = sahteTmdb((yol) => (yol === "/movie/1" ? null : { imdb_id: "tt2" }));
  const eski = { "movie:1": { i: "tt1", s: 5, g: gunOnce(100) } };
  const defter = defterAc({ tmdb, eski });
  const sonuc = await defter.coz([film(1), film(2)], { yerli: false });
  assert.deepEqual([...sonuc], [["movie:1", "tmdb:1"], ["movie:2", "tt2"]]);
  assert.equal(defter.seri(1), null);
});

test("kalıcı TMDB hatası yukarı atılır ve kalan öğeler sorulmaz", async () => {
  const tmdb = sahteTmdb(() => { throw new Error("TMDB hatası"); });
  const defter = defterAc({ tmdb });
  await assert.rejects(defter.coz(Array.from({ length: 100 }, (_, i) => film(i)), { yerli: false }), /TMDB hatası/);
  assert.ok(tmdb.cagrilar.length <= 20);
});

test("eşzamanlı istek sınırı: TMDB 20, Cinemeta 10", async () => {
  const sayac = () => {
    const s = { simdi: 0, enCok: 0 };
    s.calis = async (deger) => {
      s.enCok = Math.max(s.enCok, ++s.simdi);
      await new Promise((r) => setImmediate(r));
      s.simdi--;
      return deger;
    };
    return s;
  };
  const t = sayac();
  const c = sayac();
  const defter = defterAc({
    tmdb: { al: () => t.calis({ imdb_id: "tt1" }) },
    getir: () => c.calis(Response.json({ meta: { id: "tt1" } })),
  });
  const ogeler = (bas) => Array.from({ length: 100 }, (_, i) => film(bas + i));
  const [a] = await Promise.all([
    defter.coz(ogeler(0), { yerli: true }),
    defter.coz(ogeler(1000), { yerli: true }),
  ]);
  assert.equal(a.size, 100);
  assert.equal(t.enCok, 20);
  assert.equal(c.enCok, 10);
});

test("uzun çözümlerde her 5000 içerikte ilerleme bildirilir", async () => {
  const satirlar = [];
  const eski = Object.fromEntries(Array.from({ length: 5001 }, (_, n) => [`movie:${n}`, { i: null, s: null, g: BUGUN }]));
  const defter = defterAc({ eski, bildir: (satir) => satirlar.push(satir) });
  await defter.coz(Array.from({ length: 5001 }, (_, n) => film(n)), { yerli: false });
  assert.deepEqual(satirlar, ["Kimlikler: 5000/5001"]);
});
