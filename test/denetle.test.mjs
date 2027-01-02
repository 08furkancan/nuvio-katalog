import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { denetle } from "../araclar/denetle.mjs";
import { manifestYap, satirYaz, seriYaz, siralamaYaz } from "../src/yayin.mjs";
import { koleksiyonMetni, koleksiyonlariYap } from "../src/koleksiyon.mjs";

const ADRES = "https://ornek.test/katalog";
const CINEMETA = "https://v3-cinemeta.strem.io/meta/";
const satirBilgisi = (id, type = "movie") => ({ id, type, ad: `Satır ${id}` });
const metalar = (n, { type = "movie", ilk = 0 } = {}) =>
  Array.from({ length: n }, (_, i) => ({ id: `tt${ilk + i}`, type, name: `Ad ${ilk + i}` }));

async function siteKur(t, satirlar) {
  const kok = await mkdtemp(join(tmpdir(), "denetle-"));
  t.after(() => rm(kok, { recursive: true, force: true }));
  for (const [satir, metas] of satirlar) await satirYaz(kok, satir, metas);
  await writeFile(join(kok, "manifest.json"), JSON.stringify(manifestYap(satirlar.map(([s]) => s))));
  return kok;
}

// Cinemeta'yı taklit eder; klasör verilirse ADRES altındaki dosyaları da sunar.
function sahteGetir({ klasor, cinemeta = (id) => Response.json({ meta: { id } }) } = {}) {
  const cagrilar = [];
  const getir = async (adres) => {
    cagrilar.push(String(adres));
    if (String(adres).startsWith(CINEMETA)) return cinemeta(String(adres).match(/(tt\d+)\.json$/)[1]);
    assert.ok(klasor && String(adres).startsWith(`${ADRES}/`), `beklenmeyen istek: ${adres}`);
    try {
      return new Response(await readFile(join(klasor, String(adres).slice(ADRES.length + 1))));
    } catch {
      return new Response("yok", { status: 404 });
    }
  };
  return { getir, cagrilar, sorulan: () => cagrilar.filter((a) => a.startsWith(CINEMETA)) };
}

const icerir = (liste, ...parcalar) =>
  assert.ok(liste.some((s) => parcalar.every((p) => s.includes(p))), `${parcalar} yok: ${liste.join(" | ")}`);

test("sağlam site klasörden ve adresten hatasız, uyarısız geçer", async (t) => {
  const kok = await siteKur(t, [
    [satirBilgisi("netflix"), metalar(250)],
    [satirBilgisi("netflix", "series"), metalar(20, { type: "series" })],
  ]);
  const yerel = sahteGetir();
  assert.deepEqual(await denetle({ kok, getir: yerel.getir }), { hatalar: [], uyarilar: [] });
  assert.equal(yerel.cagrilar.length, 10);
  assert.equal(yerel.sorulan().length, 10);

  const uzak = sahteGetir({ klasor: kok });
  assert.deepEqual(await denetle({ kok: `${ADRES}/`, getir: uzak.getir }), { hatalar: [], uyarilar: [] });
  assert.ok(uzak.cagrilar.includes(`${ADRES}/catalog/movie/netflix/skip=250.json`));
});

test("eksik ve bozuk dosyalar hata olur, diğer satırlar denetlenmeye devam eder", async (t) => {
  const kok = await siteKur(t, [
    [satirBilgisi("yok"), metalar(20)],
    [satirBilgisi("bozuk"), metalar(20)],
    [satirBilgisi("kapanis"), metalar(20)],
    [satirBilgisi("kisa"), metalar(3)],
  ]);
  await rm(join(kok, "catalog/movie/yok.json"));
  await writeFile(join(kok, "catalog/movie/bozuk.json"), "<html>");
  await rm(join(kok, "catalog/movie/kapanis/skip=20.json"));
  for (const [hedef, getir] of [[kok, sahteGetir().getir], [ADRES, sahteGetir({ klasor: kok }).getir]]) {
    const { hatalar, uyarilar } = await denetle({ kok: hedef, getir });
    assert.equal(hatalar.length, 3);
    icerir(hatalar, "catalog/movie/yok.json");
    icerir(hatalar, "catalog/movie/bozuk.json");
    icerir(hatalar, "catalog/movie/kapanis/skip=20.json");
    assert.deepEqual(uyarilar, ["Satır kisa (movie): 3 içerik"]);
  }
});

test("yanlış tür, imdbRating, boş ad/kimlik ve yinelenen kimlik hatadır", async (t) => {
  const metas = metalar(20);
  metas[1].type = "series";
  metas[2].imdbRating = 7.1;
  metas[3].name = " ";
  metas[4].id = "";
  metas[6].id = metas[5].id;
  metas[7] = null;
  const kok = await siteKur(t, [[satirBilgisi("netflix"), metas]]);
  const { hatalar } = await denetle({ kok, getir: sahteGetir().getir });
  assert.equal(hatalar.length, 6);
  icerir(hatalar, "tt1", "tür");
  icerir(hatalar, "tt2", "imdbRating");
  icerir(hatalar, "tt3", "adı boş");
  icerir(hatalar, "kimliği boş");
  icerir(hatalar, "tt5", "yinelenen");
  icerir(hatalar, "bozuk öğe");
});

test("manifest okunamazsa hata olur", async (t) => {
  const kok = await siteKur(t, []);
  assert.equal((await denetle({ kok, getir: sahteGetir().getir })).hatalar.length, 1);
  await rm(join(kok, "manifest.json"));
  icerir((await denetle({ kok, getir: sahteGetir().getir })).hatalar, "manifest.json");
  const getir = async () => { throw new TypeError("fetch failed"); };
  icerir((await denetle({ kok: ADRES, getir })).hatalar, "manifest.json");
});

test("Cinemeta'da bulunmayan ve sorulamayan kimlik uyarı olur, tmdb: sorulmaz", async (t) => {
  const kok = await siteKur(t, [[satirBilgisi("netflix"), [
    ...metalar(5),
    ...Array.from({ length: 15 }, (_, i) => ({ id: `tmdb:${i}`, type: "movie", name: "Ad" })),
  ]]]);
  const yanitlar = {
    tt0: () => new Response("yok", { status: 404 }),
    tt1: () => Response.json({ meta: {} }),
    tt2: () => new Response("hata", { status: 500 }),
    tt3: () => { throw new TypeError("fetch failed"); },
    tt4: () => Response.json({ meta: { id: "tt4" } }),
  };
  const sahte = sahteGetir({ cinemeta: (id) => yanitlar[id]() });
  const { hatalar, uyarilar } = await denetle({ kok, getir: sahte.getir });
  assert.deepEqual(hatalar, []);
  assert.equal(sahte.sorulan().length, 5);
  assert.equal(uyarilar.length, 4);
  icerir(uyarilar, "tt0", "bulunamadı");
  icerir(uyarilar, "tt1", "bulunamadı");
  icerir(uyarilar, "tt2", "ulaşılamadı");
  icerir(uyarilar, "tt3", "ulaşılamadı");
});

test("aynı kimlik bir kez sorulur, en fazla 8 istek birlikte gider", async (t) => {
  const kok = await siteKur(t, [
    [satirBilgisi("a"), metalar(5)],
    [satirBilgisi("b"), metalar(5)],
    ...["c", "d", "e"].map((id, i) => [satirBilgisi(id), metalar(5, { ilk: 10 * (i + 1) })]),
  ]);
  let calisan = 0;
  let enCok = 0;
  const sahte = sahteGetir({
    cinemeta: async (id) => {
      enCok = Math.max(enCok, ++calisan);
      await new Promise((devam) => setTimeout(devam, 5));
      calisan--;
      return Response.json({ meta: { id } });
    },
  });
  await denetle({ kok, getir: sahte.getir });
  assert.equal(sahte.sorulan().length, 20);
  assert.equal(new Set(sahte.sorulan()).size, 20);
  assert.equal(enCok, 8);
});

test("seri kataloğu genre adresinden denetlenir: skip beklenmez, az içerik uyarısı yoktur", async (t) => {
  const kok = await siteKur(t, [[satirBilgisi("netflix"), metalar(20)]]);
  await seriYaz(kok, 9, metalar(3), { eski: true });
  await writeFile(join(kok, "manifest.json"),
    JSON.stringify(manifestYap([satirBilgisi("netflix")], [], [{ no: 9, ad: "Seri" }])));
  const uzak = sahteGetir({ klasor: kok });
  assert.deepEqual(await denetle({ kok: ADRES, getir: uzak.getir }), { hatalar: [], uyarilar: [] });
  assert.ok(uzak.cagrilar.includes(`${ADRES}/catalog/movie/seri-9/genre=Filmler.json`));
  assert.ok(!uzak.cagrilar.some((a) => a.includes("seri-9/skip")));
  await rm(join(kok, "catalog/movie/seri-9/genre=Filmler.json"));
  const { hatalar } = await denetle({ kok, getir: sahteGetir().getir });
  assert.equal(hatalar.length, 1);
  icerir(hatalar, "genre=Filmler.json", "dosya yok");
});

// Manifestte tek `seri` kataloğu, koleksiyon metninde kart başına bir tür.
async function seriSitesi(t, seriler) {
  const kok = await siteKur(t, []);
  for (const [no, metas] of seriler) await seriYaz(kok, no, metas);
  await writeFile(join(kok, "manifest.json"), JSON.stringify(manifestYap([], seriler)));
  const kartlar = seriler.map(([no]) => ({ no, ad: `Seri ${no}`, afis: "a" }));
  await writeFile(join(kok, "koleksiyonlar.json"),
    koleksiyonMetni(koleksiyonlariYap([], { numaralar: {}, seriler: kartlar })));
  return kok;
}

test("seri kartlarının hepsi denetlenir, en fazla 8 birlikte; Cinemeta'ya katalogdan toplam 5 sorulur", async (t) => {
  const kok = await seriSitesi(t, Array.from({ length: 20 }, (_, i) => [i + 1, metalar(3, { ilk: i * 3 })]));
  let calisan = 0;
  let enCok = 0;
  const sahte = sahteGetir({ klasor: kok });
  const getir = async (adres) => {
    if (!adres.includes("genre=")) return sahte.getir(adres);
    enCok = Math.max(enCok, ++calisan);
    await new Promise((devam) => setTimeout(devam, 5));
    calisan--;
    return sahte.getir(adres);
  };
  assert.deepEqual(await denetle({ kok: ADRES, getir }), { hatalar: [], uyarilar: [] });
  assert.equal(sahte.cagrilar.filter((a) => a.includes("/catalog/movie/seri/genre=")).length, 20);
  assert.equal(sahte.sorulan().length, 5);
  assert.equal(enCok, 8);
});

test("eksik ya da boş seri dosyası ve okunamayan ya da kartsız koleksiyon metni hatadır", async (t) => {
  const kok = await seriSitesi(t, [[1, metalar(3)], [2, []], [3, metalar(3)]]);
  await rm(join(kok, "catalog/movie/seri/genre=3.json"));
  const denetlenen = async () => (await denetle({ kok, getir: sahteGetir().getir })).hatalar;
  const hatalar = await denetlenen();
  assert.equal(hatalar.length, 2);
  icerir(hatalar, "kart 2", "boş liste");
  icerir(hatalar, "genre=3.json", "dosya yok");

  await writeFile(join(kok, "koleksiyonlar.json"), "[]");
  icerir(await denetlenen(), "koleksiyonlar.json", "seri kartı yok");
  await rm(join(kok, "koleksiyonlar.json"));
  icerir(await denetlenen(), "koleksiyonlar.json", "dosya yok");
});

test("komut hata varsa 1, yoksa 0 ile çıkar", async (t) => {
  // tt kimliği yok: komut gerçek ağa çıkmaz.
  const metas = Array.from({ length: 20 }, (_, i) => ({ id: `tmdb:${i}`, type: "movie", name: "Ad" }));
  const kok = await siteKur(t, [[satirBilgisi("netflix"), metas]]);
  const komut = fileURLToPath(new URL("../araclar/denetle.mjs", import.meta.url));
  const calistir = () => new Promise((bitti) =>
    execFile(process.execPath, [komut, kok], (hata, stdout) => bitti({ kod: hata?.code ?? 0, stdout })));
  assert.deepEqual(await calistir(), { kod: 0, stdout: "0 hata, 0 uyarı\n" });
  await rm(join(kok, "catalog/movie/netflix.json"));
  const sonuc = await calistir();
  assert.equal(sonuc.kod, 1);
  assert.match(sonuc.stdout, /HATA: .*netflix\.json[\s\S]*1 hata, 0 uyarı/);
});

test("sıralama seçenekleri sonuna kadar denetlenir: az içerik uyarısı ve Cinemeta örneklemesi yoktur", async (t) => {
  const bilgi = { ...satirBilgisi("netflix"), siralamalar: ["Yerli yeni", "Yabancı"] };
  const kok = await siteKur(t, [[bilgi, metalar(20)]]);
  await siralamaYaz(kok, bilgi, "Yerli yeni", metalar(3, { ilk: 500 }));
  await siralamaYaz(kok, bilgi, "Yabancı", metalar(150));
  const yerel = sahteGetir();
  assert.deepEqual(await denetle({ kok, getir: yerel.getir }), { hatalar: [], uyarilar: [] });
  assert.ok(!yerel.sorulan().some((a) => /tt50\d\./.test(a)));
  const uzak = sahteGetir();
  const getir = async (adres) => {
    if (String(adres).startsWith(CINEMETA)) return uzak.getir(adres);
    uzak.cagrilar.push(String(adres));
    return new Response(await readFile(join(kok, decodeURIComponent(String(adres).slice(ADRES.length + 1)))));
  };
  assert.deepEqual(await denetle({ kok: ADRES, getir }), { hatalar: [], uyarilar: [] });
  assert.ok(uzak.cagrilar.includes(`${ADRES}/catalog/movie/netflix/genre=Yerli%20yeni.json`));
  assert.ok(uzak.cagrilar.includes(`${ADRES}/catalog/movie/netflix/genre=Yabanc%C4%B1&skip=150.json`));

  const yanlis = metalar(150);
  yanlis[120].type = "series";
  await siralamaYaz(kok, bilgi, "Yabancı", yanlis);
  await rm(join(kok, "catalog/movie/netflix/genre=Yerli yeni.json"));
  const { hatalar } = await denetle({ kok, getir: sahteGetir().getir });
  assert.equal(hatalar.length, 2);
  icerir(hatalar, "Satır netflix (movie) Yabancı", "tt120", "tür");
  icerir(hatalar, "Satır netflix (movie) Yerli yeni", "dosya yok");
});

test("imdbRating yalnız 0-10 arası tek ondalıklı metinse geçer", async (t) => {
  const metas = metalar(20);
  ["7.1", "10.0", "0.0", "10.1", "7", "7.12"].forEach((puan, i) => { metas[i].imdbRating = puan; });
  const kok = await siteKur(t, [[satirBilgisi("netflix"), metas]]);
  const { hatalar } = await denetle({ kok, getir: sahteGetir().getir });
  assert.equal(hatalar.length, 4);
  for (const tt of ["tt2", "tt3", "tt4", "tt5"]) icerir(hatalar, tt, "imdbRating");
});

// adlar: kart adı -> liste; metin: koleksiyonlar.json'a kaynak olarak giren adlar.
async function kartSitesi(t, adlar, metin = Object.keys(adlar)) {
  const kok = await siteKur(t, []);
  for (const [ad, metas] of Object.entries(adlar)) await siralamaYaz(kok, { type: "movie", id: "kart" }, ad, metas);
  await writeFile(join(kok, "manifest.json"), JSON.stringify(manifestYap([], [], [], ["movie"])));
  const sources = metin.map((genre) => ({ type: "movie", catalogId: "kart", genre }));
  await writeFile(join(kok, "koleksiyonlar.json"), JSON.stringify([{ folders: [{ sources }] }]));
  return kok;
}

test("kart listeleri sayfalarıyla denetlenir, adres kodlanır", async (t) => {
  const kok = await kartSitesi(t, { "Yapay Zekâ": metalar(150) });
  const cagrilar = [];
  const sahte = sahteGetir();
  const getir = async (adres) => {
    if (String(adres).startsWith(CINEMETA)) return sahte.getir(adres);
    cagrilar.push(String(adres));
    return new Response(await readFile(join(kok, decodeURIComponent(String(adres).slice(ADRES.length + 1)))));
  };
  assert.deepEqual(await denetle({ kok: ADRES, getir }), { hatalar: [], uyarilar: [] });
  assert.ok(cagrilar.includes(`${ADRES}/catalog/movie/kart/genre=Yapay%20Zek%C3%A2&skip=150.json`));
  assert.equal(sahte.sorulan().length, 5);
});

test("adresi olmayan, boş ya da bozuk kart listesi ve kaynaksız metin hatadır", async (t) => {
  const kok = await kartSitesi(t, { Bos: [], Bozuk: metalar(12) }, ["Bos", "Bozuk", "Yok"]);
  await writeFile(join(kok, "catalog/movie/kart/genre=Bozuk.json"), "<html>");
  const denetlenen = async () => (await denetle({ kok, getir: sahteGetir().getir })).hatalar;
  const hatalar = await denetlenen();
  assert.equal(hatalar.length, 3);
  icerir(hatalar, "Kart Bos", "boş liste");
  icerir(hatalar, "Kart Bozuk", "bozuk içerik");
  icerir(hatalar, "Kart Yok", "dosya yok");
  await writeFile(join(kok, "koleksiyonlar.json"), "[]");
  icerir(await denetlenen(), "koleksiyonlar.json", "kart kaynağı yok");
});
