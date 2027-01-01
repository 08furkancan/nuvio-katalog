import { test } from "node:test";
import assert from "node:assert/strict";
import { tmdbIstemcisi } from "../src/tmdb.mjs";

const yanit = (durum, govde = {}, basliklar = {}) =>
  new Response(JSON.stringify(govde), { status: durum, headers: basliklar });

// Sırayla yanıt veren sahte getir; Error ise atar, son eleman tekrarlanır.
function sahte(...sonuclar) {
  const cagrilar = [];
  const getir = async (url, secenek) => {
    cagrilar.push({ url: new URL(url), secenek });
    const s = sonuclar[Math.min(cagrilar.length, sonuclar.length) - 1];
    if (s instanceof Error) throw s;
    return s.clone();
  };
  return { getir, cagrilar };
}

function kur(sonuclar, anahtar = "gizli123") {
  const { getir, cagrilar } = sahte(...sonuclar);
  const beklemeler = [];
  const bekle = async (ms) => { beklemeler.push(ms); };
  return { tmdb: tmdbIstemcisi({ anahtar, getir, bekle }), cagrilar, beklemeler };
}

test("429 gelince Retry-After kadar bekleyip yeniden dener", async () => {
  const { tmdb, beklemeler, cagrilar } = kur([yanit(429, {}, { "Retry-After": "2" }), yanit(200, { tamam: 1 })]);
  assert.deepEqual(await tmdb.al("/movie/1"), { tamam: 1 });
  assert.ok(beklemeler.includes(2000));
  assert.equal(cagrilar.length, 2);
});

test("5xx en çok 5 kez denenir, sonra hata atar", async () => {
  const { tmdb, cagrilar, beklemeler } = kur([yanit(503)]);
  await assert.rejects(tmdb.al("/movie/1"), /503/);
  assert.equal(cagrilar.length, 5);
  assert.deepEqual(beklemeler, [1000, 2000, 4000, 8000]);
});

test("404 null döner", async () => {
  const { tmdb, cagrilar } = kur([yanit(404)]);
  assert.equal(await tmdb.al("/movie/1"), null);
  assert.equal(cagrilar.length, 1);
});

test("401 yeniden denenmez ve açık mesaj verir", async () => {
  const { tmdb, cagrilar } = kur([yanit(401)]);
  await assert.rejects(tmdb.al("/movie/1"), /TMDB anahtarı geçersiz/);
  assert.equal(cagrilar.length, 1);
});

test("ağ kopması yeniden denenir", async () => {
  const { tmdb, cagrilar } = kur([new TypeError("fetch failed"), yanit(200, { tamam: 1 })]);
  assert.deepEqual(await tmdb.al("/movie/1"), { tamam: 1 });
  assert.equal(cagrilar.length, 2);
});

test("hata metninde anahtar geçmez", async () => {
  const kopma = new TypeError("fetch failed: https://x/?api_key=gizli123", { cause: "gizli123" });
  for (const sonuc of [kopma, yanit(500), yanit(401), yanit(400)]) {
    const { tmdb } = kur([sonuc]);
    await assert.rejects(tmdb.al("/movie/1"), (err) => {
      assert.ok(!err.message.includes("gizli123"));
      assert.ok(!String(err.cause ?? "").includes("gizli123"));
      return true;
    });
  }
});

test("32 haneli anahtar api_key, diğerleri Bearer olarak gider", async () => {
  const kisa = "a".repeat(32);
  const a = kur([yanit(200)], kisa);
  await a.tmdb.al("/discover/movie", { with_genres: "27", "vote_count.gte": 10 });
  const { url, secenek } = a.cagrilar[0];
  assert.equal(url.origin + url.pathname, "https://api.themoviedb.org/3/discover/movie");
  assert.equal(url.searchParams.get("api_key"), kisa);
  assert.equal(url.searchParams.get("with_genres"), "27");
  assert.equal(url.searchParams.get("vote_count.gte"), "10");
  assert.equal(secenek.headers.Authorization, undefined);

  const uzun = "eyJ" + "b".repeat(100);
  const b = kur([yanit(200)], uzun);
  await b.tmdb.al("/movie/1");
  assert.equal(b.cagrilar[0].url.searchParams.get("api_key"), null);
  assert.equal(b.cagrilar[0].secenek.headers.Authorization, `Bearer ${uzun}`);
});

test("saniyede 35 isteği aşmaz", async () => {
  let saat = 0;
  const zamanlar = [];
  const beklemeler = [];
  const tmdb = tmdbIstemcisi({
    anahtar: "gizli123",
    simdi: () => saat,
    bekle: async (ms) => { beklemeler.push(ms); saat += ms; },
    getir: async () => { zamanlar.push(saat); return yanit(200); },
  });
  await Promise.all(Array.from({ length: 71 }, (_, i) => tmdb.al(`/movie/${i}`)));
  assert.equal(zamanlar.length, 71);
  assert.ok(beklemeler.length >= 2);
  for (let i = 35; i < zamanlar.length; i++) assert.ok(zamanlar[i] - zamanlar[i - 35] >= 1000);
});
