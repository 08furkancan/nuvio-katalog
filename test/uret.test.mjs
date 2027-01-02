import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { uret } from "../src/uret.mjs";

const BUGUN = "2027-01-01";
const SITE = "https://ornek.test/katalog";
const platformlar = [
  { id: "netflix", ad: "Netflix", yerli: false },
  { id: "exxen", ad: "Exxen", yerli: true },
];
const turler = [{ id: "tur-korku", ad: "Korku", film: { tur: "27" }, dizi: { tur: "27" } }];
const numaralar = { saglayici: { netflix: [8], exxen: [500] }, ag: {}, sirket: {}, kelime: {}, logo: {} };

const gecici = [];
after(() => Promise.all(gecici.map((k) => rm(k, { recursive: true, force: true }))));
async function klasor() {
  const yol = await mkdtemp(join(tmpdir(), "uret-"));
  gecici.push(yol);
  return yol;
}

const aralik = (bas, n) => Array.from({ length: n }, (_, i) => bas + i);
const icerik = (id, ad) => ({
  id, title: ad ?? `Film ${id}`, name: ad ?? `Dizi ${id}`, original_language: "en", overview: "Konu",
  poster_path: `/${id}.jpg`, release_date: "2001-01-01", first_air_date: "2001-01-01",
  popularity: 100000 - id, genre_ids: [], adult: false,
});
// Satır başına içerik numaraları; anahtar "movie:netflix" biçiminde.
const varsayilan = () => ({
  "movie:netflix": aralik(1, 150), "series:netflix": aralik(1000, 30),
  "movie:exxen": aralik(2000, 25), "series:exxen": aralik(3000, 25),
  "movie:tur-korku": aralik(4000, 25), "series:tur-korku": aralik(5000, 25),
});

function sahteTmdb(satirlar, { adlar = {}, seriler = {}, trend = [] } = {}) {
  return {
    al: async (yol, p = {}) => {
      if (yol.startsWith("/watch/providers/")) {
        return { results: [8, 500].map((no) => ({ provider_id: no, display_priorities: { TR: 1 } })) };
      }
      if (yol.startsWith("/genre/")) return { genres: [] };
      if (yol.startsWith("/trending/")) return { results: trend.map((id) => ({ id })), total_pages: 1 };
      if (yol.startsWith("/discover/")) {
        const type = yol.endsWith("movie") ? "movie" : "series";
        const id = { 8: "netflix", 500: "exxen" }[p.with_watch_providers] ?? "tur-korku";
        const results = (satirlar[`${type}:${id}`] ?? []).map((no) => icerik(no, adlar[no]));
        return { results, total_pages: 1 };
      }
      if (yol.startsWith("/collection/")) {
        const no = Number(yol.split("/")[2]);
        const parts = Object.keys(seriler).filter((f) => seriler[f] === no)
          .map((f) => ({ ...icerik(Number(f)), vote_count: 5000, vote_average: 7 }));
        return { id: no, name: `Seri ${no} Koleksiyonu`, poster_path: `/s${no}.jpg`, parts };
      }
      const no = Number(yol.split("/")[2]);
      return { imdb_id: `tt${no}`, belongs_to_collection: seriler[no] ? { id: seriler[no] } : null };
    },
  };
}

// Cinemeta her şeyi bulur (yok kümesi dışında); site istekleri verilen klasörden karşılanır.
function sahteGetir({ yayin, yok = [] } = {}) {
  const cagrilar = [];
  const getir = async (adres) => {
    const url = String(adres);
    cagrilar.push(url);
    if (url.startsWith(SITE)) {
      try {
        return new Response(await readFile(join(yayin, decodeURIComponent(url.slice(SITE.length + 1))), "utf8"));
      } catch {
        return new Response("yok", { status: 404 });
      }
    }
    const tt = url.split("/").at(-1).replace(".json", "");
    return yok.includes(tt) ? new Response("", { status: 404 }) : Response.json({ meta: { id: tt } });
  };
  return Object.assign(getir, { cagrilar });
}

const ilkDurum = () => ({ yayinlandi: false, satirlar: {} });
const calistir = async (ek = {}) => {
  const cikti = ek.cikti ?? await klasor();
  const sonuc = await uret({
    tmdb: sahteTmdb(varsayilan()), getir: sahteGetir(), durum: ilkDurum(), siteKoku: SITE,
    bugun: BUGUN, platformlar, turler, numaralar, seriListesi: [], kartKoleksiyonlari: [], ...ek, cikti,
  });
  return { ...sonuc, cikti };
};
const oku = async (kok, yol) => JSON.parse(await readFile(join(kok, yol), "utf8"));
const idler = async (kok, yol) => (await oku(kok, yol)).metas.map((m) => m.id);
async function dosyalar(kok) {
  const hepsi = await readdir(kok, { recursive: true, withFileTypes: true });
  return hepsi.filter((d) => d.isFile()).map((d) => relative(kok, join(d.parentPath, d.name)).replaceAll("\\", "/"));
}

test("yayın klasörü eksiksiz yazılır, durum yeni nesnedir, eski dosyalar silinir", async () => {
  const cikti = await klasor();
  await writeFile(join(cikti, "eski.txt"), "eski");
  const durum = ilkDurum();
  const sonuc = await calistir({ cikti, durum });

  const yazilan = await dosyalar(cikti);
  for (const yol of ["manifest.json", "index.html", "koleksiyonlar.json", "durum/kimlikler.json",
    "catalog/movie/netflix.json", "catalog/movie/netflix/skip=100.json", "catalog/movie/netflix/skip=150.json",
    "catalog/series/tur-korku.json", "kart/netflix.jpg", "kart/exxen.jpg"]) {
    assert.ok(yazilan.includes(yol), yol);
  }
  assert.ok(!yazilan.includes("eski.txt"));
  assert.equal((await oku(cikti, "manifest.json")).catalogs.length, 6);
  assert.equal((await oku(cikti, "koleksiyonlar.json")).length, 2);
  assert.deepEqual(durum, ilkDurum());
  assert.equal(sonuc.durum.yayinlandi, false);
  assert.deepEqual(sonuc.durum.satirlar["movie:netflix"], { sayi: 150, kucukGece: 0 });
  assert.deepEqual(sonuc.durum.satirlar["series:netflix"], { sayi: 30, kucukGece: 0 });
});

test("yerli kimlikler önce çözülür: aynı içerik her satırda aynı kimliği alır", async () => {
  const satirlar = { ...varsayilan(), "movie:netflix": [1], "movie:exxen": [7], "movie:tur-korku": [7] };
  const { cikti } = await calistir({ tmdb: sahteTmdb(satirlar), getir: sahteGetir({ yok: ["tt7"] }) });
  assert.deepEqual(await idler(cikti, "catalog/movie/exxen.json"), ["tmdb:7"]);
  assert.deepEqual(await idler(cikti, "catalog/movie/tur-korku.json"), ["tmdb:7"]);
});

test("iki platformda olan içerik tek platformda kalır, tür satırından çıkmaz", async () => {
  const satirlar = { ...varsayilan(), "movie:netflix": [1, 7], "movie:exxen": [7, 8], "movie:tur-korku": [7] };
  const { cikti } = await calistir({ tmdb: sahteTmdb(satirlar) });
  assert.deepEqual(await idler(cikti, "catalog/movie/netflix.json"), ["tt1", "tt7"]);
  assert.deepEqual(await idler(cikti, "catalog/movie/exxen.json"), ["tt8"]);
  assert.deepEqual(await idler(cikti, "catalog/movie/tur-korku.json"), ["tt7"]);
});

test("platform kuralı yeniyse platform satırı eski sayıyla kıyaslanmaz, tür satırı kıyaslanır", async () => {
  const ilk = await calistir();
  const buyuk = { sayi: 5000, kucukGece: 0 };
  const durum = {
    yayinlandi: true, seriler: [],
    satirlar: { ...ilk.durum.satirlar, "movie:netflix": buyuk, "movie:tur-korku": buyuk },
  };
  const ikinci = await calistir({ durum, getir: sahteGetir({ yayin: ilk.cikti }) });
  assert.deepEqual(ikinci.durum.satirlar["movie:netflix"], { sayi: 150, kucukGece: 0 });
  assert.deepEqual(ikinci.durum.satirlar["movie:tur-korku"], { sayi: 5000, kucukGece: 1 });
  // Sonraki gece koruma yeniden devrededir.
  const ucuncu = await calistir({
    durum: { ...ikinci.durum, satirlar: { ...ikinci.durum.satirlar, "movie:netflix": buyuk } },
    getir: sahteGetir({ yayin: ikinci.cikti }),
  });
  assert.deepEqual(ucuncu.durum.satirlar["movie:netflix"], { sayi: 5000, kucukGece: 1 });
});

test("seri katalogları ve kartları toplanan filmlerden kurulur, sayısı raporlanır, azsa UYARI yazılır", async () => {
  const tmdb = sahteTmdb(varsayilan(), { seriler: { 1: 9, 9998: 9, 9999: 9 } });
  const bildirilen = [];
  const { cikti, rapor, durum } = await calistir({ tmdb, bildir: (n) => bildirilen.push(n) });
  const [populer, , seriler] = await oku(cikti, "koleksiyonlar.json");
  assert.deepEqual(seriler.folders.map((f) => [f.id, f.title]), [["seri-9", "Seri 9"]]);
  assert.equal(populer.folders[0].coverImageUrl, `${SITE}/kart/netflix.jpg`);
  assert.deepEqual(await idler(cikti, "catalog/movie/seri/genre=9.json"), ["tt1", "tt9998", "tt9999"]);
  assert.ok(!(await dosyalar(cikti)).some((y) => y.startsWith("catalog/movie/seri-")));
  assert.deepEqual((await oku(cikti, "manifest.json")).catalogs.at(-1).id, "seri");
  assert.deepEqual(durum.seriKartlari, [9]);
  assert.ok(!("seriler" in durum));
  assert.ok(!("movie:seri-9" in durum.satirlar));
  assert.ok(bildirilen.includes("Seri kartı: 1"), bildirilen.join("\n"));
  assert.match(rapor, /: 6 satır,/);
  assert.match(rapor, /^- 1 seri kartı$/m);
  assert.match(rapor, /UYARI: Seri kartı: 1/);
});

test("eski seri katalogları korunur ve büyümez, yayınlanan numaralar birikir", async () => {
  const tmdb = sahteTmdb(varsayilan(), { seriler: { 1: 9, 9998: 9, 9999: 9, 500001: 5, 500002: 6 } });
  const { cikti, durum } = await calistir({
    tmdb, durum: { ...ilkDurum(), seriler: [77, 5], seriKartlari: [88, 6] },
  });
  assert.deepEqual(durum.seriler, [77, 5]);
  assert.deepEqual(durum.seriKartlari, [5, 6, 9, 77, 88]);
  for (const yol of ["catalog/movie/seri-5.json", "catalog/movie/seri-5/genre=Filmler.json", "catalog/movie/seri/genre=5.json"]) {
    assert.deepEqual(await idler(cikti, yol), ["tt500001"]);
  }
  assert.deepEqual(await idler(cikti, "catalog/movie/seri/genre=6.json"), ["tt500002"]);
  assert.ok(!(await dosyalar(cikti)).some((y) => /seri-(6|9)\b/.test(y)));
  const { catalogs } = await oku(cikti, "manifest.json");
  assert.deepEqual(catalogs.map((k) => k.id).filter((id) => id.startsWith("seri")), ["seri", "seri-5"]);
  const seriler = (await oku(cikti, "koleksiyonlar.json")).at(-1);
  assert.deepEqual(seriler.folders.map((f) => f.id), ["seri-9"]);
});

test("seri listesindeki seri, filmi toplanmasa da kart olur", async () => {
  const tmdb = sahteTmdb(varsayilan(), { seriler: { 500001: 5, 500002: 5 } });
  const { cikti } = await calistir({ tmdb, seriListesi: [5] });
  assert.deepEqual((await oku(cikti, "koleksiyonlar.json")).at(-1).folders.map((f) => f.id), ["seri-5"]);
});

test("öne alınan içerik platform ana satırında trendin de önündedir, sekmeler değişmez", async () => {
  const { cikti } = await calistir({
    tmdb: sahteTmdb(varsayilan(), { trend: aralik(1, 12) }), oneCikan: new Map([["movie:netflix", [140]]]),
  });
  assert.deepEqual((await idler(cikti, "catalog/movie/netflix.json")).slice(0, 3), ["tt140", "tt1", "tt2"]);
  assert.equal((await idler(cikti, "catalog/movie/netflix/genre=Popüler.json"))[0], "tt1");
  assert.equal((await idler(cikti, "catalog/movie/netflix/genre=Trend.json"))[0], "tt1");
});

test("kart resimleri site/kart klasörüne birebir kopyalanır", async () => {
  const { cikti } = await calistir();
  const kaynak = fileURLToPath(new URL("../ayar/kart", import.meta.url));
  for (const ad of await readdir(kaynak)) {
    assert.deepEqual(await readFile(join(cikti, "kart", ad)), await readFile(join(kaynak, ad)), ad);
  }
});

test("aynı satırda aynı kimliğe düşen iki içerikten ilki kalır", async () => {
  const temel = sahteTmdb({ ...varsayilan(), "movie:netflix": [1, 2] });
  const tmdb = { al: async (yol, p) => (/^\/movie\/[12]$/.test(yol) ? { imdb_id: "tt55" } : temel.al(yol, p)) };
  const { cikti, durum } = await calistir({ tmdb });
  const metas = (await oku(cikti, "catalog/movie/netflix.json")).metas;
  assert.deepEqual(metas.map((m) => [m.id, m.name]), [["tt55", "Film 1"]]);
  assert.equal(durum.satirlar["movie:netflix"].sayi, 1);
});

test("bir satır 200 ile boş dönerse eski içeriği yayınlanır", async () => {
  const ilk = await calistir();
  const durum = { ...ilk.durum, yayinlandi: true };
  const kopya = structuredClone(durum);
  const getir = sahteGetir({ yayin: ilk.cikti });
  const ikinci = await calistir({
    tmdb: sahteTmdb({ ...varsayilan(), "movie:netflix": [] }), getir, durum,
  });
  for (const yol of ["catalog/movie/netflix.json", "catalog/movie/netflix/skip=100.json"]) {
    assert.deepEqual(await oku(ikinci.cikti, yol), await oku(ilk.cikti, yol));
  }
  assert.deepEqual(ikinci.durum.satirlar["movie:netflix"], { sayi: 150, kucukGece: 1 });
  assert.equal(ikinci.durum.yayinlandi, true);
  assert.deepEqual(durum, kopya);
  assert.match(ikinci.rapor, /KORUNDU: Netflix \(film\)/);
  assert.ok(getir.cagrilar.includes(`${SITE}/durum/kimlikler.json`));
});

test("yayinlandi true iken site okunamazsa uret reddeder ve çıktıya dokunmaz", async () => {
  const cikti = await klasor();
  await writeFile(join(cikti, "eski.txt"), "eski");
  const durum = { yayinlandi: true, satirlar: {} };
  await assert.rejects(calistir({ cikti, durum, getir: sahteGetir({ yayin: cikti }) }), /Önceki yayın okunamadı/);
  assert.deepEqual(await dosyalar(cikti), ["eski.txt"]);
});

test("yayinlandi false iken küçülme koruması uygulanmaz ve site istenmez", async () => {
  const getir = sahteGetir();
  const durum = { yayinlandi: false, satirlar: { "movie:netflix": { sayi: 5000, kucukGece: 0 } } };
  const sonuc = await calistir({ durum, getir });
  assert.equal((await idler(sonuc.cikti, "catalog/movie/netflix.json")).length, 100);
  assert.deepEqual(sonuc.durum.satirlar["movie:netflix"], { sayi: 150, kucukGece: 0 });
  assert.ok(!getir.cagrilar.some((a) => a.startsWith(SITE)));
});

test("bir satırın isteği kalıcı hata verirse uret reddeder", async () => {
  const temel = sahteTmdb(varsayilan());
  const tmdb = {
    al: async (yol, p) => {
      if (p?.with_watch_providers === "500") throw new Error("TMDB isteği başarısız (/discover/movie): HTTP 500");
      return temel.al(yol, p);
    },
  };
  await assert.rejects(calistir({ tmdb }), /HTTP 500/);
});

test("bütün satırlar boşsa uret reddeder", async () => {
  await assert.rejects(calistir({ tmdb: sahteTmdb({}) }), /Bütün satırlar boş/);
});

test("20'den az içerikli satır raporda UYARI olarak geçer", async () => {
  const satirlar = { ...varsayilan(), "series:exxen": aralik(3000, 19), "movie:exxen": aralik(2000, 20) };
  const { rapor } = await calistir({ tmdb: sahteTmdb(satirlar) });
  assert.match(rapor, /UYARI: Exxen \(dizi\): 19/);
  assert.doesNotMatch(rapor, /UYARI: Exxen \(film\)/);
});

test("çıktıda anahtar yoktur", async () => {
  const anahtar = "sahte-anahtar-0123456789";
  const { cikti } = await calistir({ anahtar });
  for (const yol of await dosyalar(cikti)) {
    assert.ok(!(await readFile(join(cikti, yol), "utf8")).includes(anahtar), yol);
  }
  const sizan = await klasor();
  const tmdb = sahteTmdb(varsayilan(), { adlar: { 5000: `Ad ${anahtar}` } });
  await assert.rejects(calistir({ anahtar, tmdb, cikti: sizan }), (hata) => {
    assert.match(hata.message, /anahtar/i);
    assert.ok(!hata.message.includes(anahtar));
    return true;
  });
  await assert.rejects(readdir(sizan), { code: "ENOENT" });
});

test("TMDB_KEY yokken ana program açık mesajla 1 ile çıkar", () => {
  const env = { ...process.env };
  delete env.TMDB_KEY;
  const sonuc = spawnSync(process.execPath, [fileURLToPath(new URL("../src/uret.mjs", import.meta.url))],
    { env, encoding: "utf8" });
  assert.equal(sonuc.status, 1);
  assert.match(sonuc.stderr, /TMDB_KEY/);
});

test("watch/providers boşsa uret reddeder", async () => {
  const temel = sahteTmdb(varsayilan());
  const tmdb = { al: async (yol, p) => (yol.startsWith("/watch/") ? { results: [] } : temel.al(yol, p)) };
  await assert.rejects(calistir({ tmdb }), /watch\/providers/);
});

test("ülkeler birleşir, konu tamamlanır, dil meta'ya sızmaz, platform satırları bildirilir", async () => {
  const temel = sahteTmdb(varsayilan());
  const ulkeFilmleri = { TR: [1, 2], DE: [2, 3] };
  const tmdb = {
    al: async (yol, p) => {
      if (yol.startsWith("/watch/providers/")) {
        return { results: [{ provider_id: 8, display_priorities: { TR: 1, DE: 2 } }] };
      }
      if (yol.endsWith("/translations")) return { translations: [{ iso_639_1: "ja", data: { overview: "Arasuji" } }] };
      if (yol === "/discover/movie" && p.with_watch_providers === "8") {
        const results = ulkeFilmleri[p.watch_region].map((no) => (no === 3
          ? { ...icerik(no), original_language: "ja", overview: "" }
          : icerik(no)));
        return { results, total_pages: 1 };
      }
      return temel.al(yol, p);
    },
  };
  const notlar = [];
  const { cikti } = await calistir({ tmdb, bildir: (n) => notlar.push(n) });
  const { metas } = await oku(cikti, "catalog/movie/netflix.json");
  // Türkiye'de olanlar (1, 2) popülerlik sırasında; yalnız DE'de olan (3) geride.
  assert.deepEqual(metas.map((m) => [m.id, m.description]), [["tt1", "Konu"], ["tt2", "Konu"], ["tt3", "Arasuji"]]);
  assert.ok(metas.every((m) => !("dil" in m)));
  assert.ok(notlar.includes("Netflix (film): 3 içerik"), notlar.join("\n"));
});

const ADLAR = ["Popüler", "Trend", "Yeni", "En iyi", "Yerli", "Yerli yeni", "Yabancı"];

test("platform satırlarının yedi sıralama dosyası yazılır, manifest ve koleksiyon yalnız dolu sekmeleri gösterir", async () => {
  const { cikti, durum } = await calistir({ tmdb: sahteTmdb(varsayilan(), { trend: aralik(1, 12).reverse() }) });
  for (const [type, id] of [["movie", "netflix"], ["series", "netflix"], ["movie", "exxen"], ["series", "exxen"]]) {
    for (const ad of ADLAR) await oku(cikti, `catalog/${type}/${id}/genre=${ad}.json`);
  }
  assert.deepEqual(await idler(cikti, "catalog/movie/netflix/genre=Trend.json"), aralik(1, 12).reverse().map((n) => `tt${n}`));
  // Ana satır trendle başlar ve eksilmez; Popüler sekmesi popülerlik sırasını korur.
  const ana = await idler(cikti, "catalog/movie/netflix.json");
  assert.deepEqual(ana.slice(0, 13), [...aralik(1, 12).reverse(), 13].map((n) => `tt${n}`));
  assert.equal((await idler(cikti, "catalog/movie/netflix/skip=100.json")).length, 50);
  assert.deepEqual((await idler(cikti, "catalog/movie/netflix/genre=Popüler.json")).slice(0, 3), ["tt1", "tt2", "tt3"]);
  assert.deepEqual(await oku(cikti, "catalog/movie/netflix/genre=Yerli.json"), { metas: [] });
  assert.equal((await idler(cikti, "catalog/movie/netflix/genre=Yabancı&skip=100.json")).length, 50);
  assert.ok(!(await dosyalar(cikti)).some((y) => y.startsWith("catalog/movie/tur-korku/genre=")));

  const { catalogs } = await oku(cikti, "manifest.json");
  const secenek = (type, id) => catalogs.find((k) => k.type === type && k.id === id).extra.find((e) => e.name === "genre")?.options;
  assert.deepEqual(secenek("movie", "netflix"), ["Popüler", "Trend", "Yeni"]);
  assert.deepEqual(secenek("series", "netflix"), ["Yeni"]);
  assert.equal(secenek("movie", "tur-korku"), undefined);
  const [netflix] = (await oku(cikti, "koleksiyonlar.json"))[0].folders;
  assert.deepEqual(netflix.sources.map((s) => [s.type, s.genre]), [
    ["movie", undefined], ["series", undefined], ["movie", "Popüler"], ["movie", "Trend"], ["movie", "Yeni"], ["series", "Yeni"],
  ]);
  assert.equal(durum.siralama, 1);
});

test("korunan satırda sıralamalar: eski yayında varsa oradan gelir, yoksa yeni listeden kurulur", async () => {
  const ilk = await calistir({ tmdb: sahteTmdb(varsayilan(), { trend: aralik(1, 12) }) });
  const kucuk = sahteTmdb({ ...varsayilan(), "movie:netflix": [1, 2] });

  const eskiden = await calistir({
    tmdb: kucuk, durum: { ...ilk.durum, yayinlandi: true }, getir: sahteGetir({ yayin: ilk.cikti }),
  });
  for (const ad of ADLAR) {
    const yol = `catalog/movie/netflix/genre=${ad}.json`;
    assert.deepEqual(await oku(eskiden.cikti, yol), await oku(ilk.cikti, yol), ad);
  }
  assert.deepEqual(await oku(eskiden.cikti, "catalog/movie/netflix/genre=Yabancı&skip=100.json"),
    await oku(ilk.cikti, "catalog/movie/netflix/genre=Yabancı&skip=100.json"));

  const { siralama, ...surumsuz } = ilk.durum;
  const getir = sahteGetir({ yayin: ilk.cikti });
  const yeniden = await calistir({ tmdb: kucuk, durum: { ...surumsuz, yayinlandi: true }, getir });
  assert.deepEqual(await idler(yeniden.cikti, "catalog/movie/netflix/genre=Yeni.json"), ["tt1", "tt2"]);
  assert.equal((await idler(yeniden.cikti, "catalog/movie/netflix.json")).length, 100);
  assert.ok(!getir.cagrilar.some((a) => a.includes("genre=")));
  assert.equal(yeniden.durum.siralama, 1);
});

test("trend listesi alınamazsa uret reddeder", async () => {
  const temel = sahteTmdb(varsayilan());
  const tmdb = { al: async (yol, p) => (yol.startsWith("/trending/tv") ? null : temel.al(yol, p)) };
  await assert.rejects(calistir({ tmdb }), /trending\/tv/);
});

const KARTLAR = [{ id: "vitrin", title: "Vitrin", kartlar: [
  { ad: "Trend", film: { trend: true } },
  { ad: "Tema", film: { sorgu: { with_keywords: "1" } }, dizi: { sorgu: { with_keywords: "1" } } },
] }];
// Tema sorgusunun sonuçları ayrıdır; gerisi satır sahtesinden gelir.
const kartTmdb = (tema) => {
  const temel = sahteTmdb(varsayilan(), { trend: aralik(1, 12) });
  return {
    al: async (yol, p) => {
      if (p?.with_keywords !== "1") return temel.al(yol, p);
      const liste = tema[yol.endsWith("movie") ? "movie" : "series"];
      return { results: liste.map((no) => ({ ...icerik(no), vote_average: 7, vote_count: 50 })), total_pages: 1 };
    },
  };
};
const kartliCalistir = (tema, ek = {}) =>
  calistir({ tmdb: kartTmdb(tema), kartKoleksiyonlari: KARTLAR, ...ek });

test("kartlar uçtan uca yazılır; 10'dan az listeli tür gösterilmez; yerleştirmeye katılmaz", async () => {
  const { cikti, durum, rapor } = await kartliCalistir({ movie: aralik(1, 150), series: aralik(7000, 9) });
  assert.equal((await idler(cikti, "catalog/movie/kart/genre=Tema.json")).length, 100);
  assert.equal((await idler(cikti, "catalog/movie/kart/genre=Tema&skip=100.json")).length, 50);
  assert.equal((await idler(cikti, "catalog/movie/kart/genre=Trend.json")).length, 12);
  assert.equal((await idler(cikti, "catalog/movie/netflix.json")).length, 100);
  assert.ok(!(await dosyalar(cikti)).some((y) => y.startsWith("catalog/series/kart")));
  assert.deepEqual((await oku(cikti, "manifest.json")).catalogs.filter((k) => k.id === "kart").map((k) => k.type), ["movie"]);
  const [vitrin] = await oku(cikti, "koleksiyonlar.json");
  assert.deepEqual(vitrin.folders.map((f) => [f.id, f.sources.map((s) => s.type)]),
    [["vitrin-trend", ["movie"]], ["vitrin-tema", ["movie"]]]);
  assert.deepEqual(durum.kartlar, { "movie/Trend": { sayi: 12, kucukGece: 0 }, "movie/Tema": { sayi: 150, kucukGece: 0 } });
  assert.match(rapor, /^- 2 kart listesi$/m);
});

test("yayınlanmış kart küçülünce korunur, sonra küçük hali yazılır; ayardan çıksa da kaybolmaz", async () => {
  const ilk = await kartliCalistir({ movie: aralik(1, 150), series: [] });
  const tema = "catalog/movie/kart/genre=Tema.json";
  const ikinci = await kartliCalistir({ movie: [1, 2], series: [] },
    { durum: { ...ilk.durum, yayinlandi: true }, getir: sahteGetir({ yayin: ilk.cikti }) });
  assert.deepEqual(await oku(ikinci.cikti, tema), await oku(ilk.cikti, tema));
  assert.deepEqual(ikinci.durum.kartlar["movie/Tema"], { sayi: 150, kucukGece: 1 });
  assert.match(ikinci.rapor, /KORUNDU: Kart Tema \(film\)/);

  const durum = { ...ikinci.durum, kartlar: { ...ikinci.durum.kartlar, "movie/Tema": { sayi: 150, kucukGece: 2 } } };
  const ucuncu = await kartliCalistir({ movie: [1, 2], series: [] },
    { durum, getir: sahteGetir({ yayin: ikinci.cikti }) });
  assert.deepEqual(await idler(ucuncu.cikti, tema), ["tt1", "tt2"]);
  assert.deepEqual((await oku(ucuncu.cikti, "koleksiyonlar.json"))[0].folders.map((f) => f.title), ["Trend"]);

  const dorduncu = await kartliCalistir({ movie: [], series: [] },
    { durum: ucuncu.durum, getir: sahteGetir({ yayin: ucuncu.cikti }), kartKoleksiyonlari: [] });
  assert.deepEqual(await idler(dorduncu.cikti, tema), ["tt1", "tt2"]);
  assert.ok((await oku(dorduncu.cikti, "manifest.json")).catalogs.some((k) => k.id === "kart"));
});
