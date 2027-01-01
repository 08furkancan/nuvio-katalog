import { test } from "node:test";
import assert from "node:assert/strict";
import { platformlar } from "../ayar/platformlar.mjs";
import { turler } from "../ayar/turler.mjs";
import { satirlariKur } from "../src/satirlar.mjs";

const BUGUN = "2027-01-01";

// Testlerin kendi sahte numaraları; ayar/numaralar.json kullanılmaz.
const adlar = [...new Set(turler.flatMap((t) => [t.film, t.dizi])
  .flatMap((s) => [...(s.kelimeler ?? []), ...(s.haric ?? [])]))];
const kelime = Object.fromEntries(adlar.map((ad, i) => [ad, 1000 + i]));
const numaralar = {
  saglayici: { netflix: [8, 175], hulu: [15], appletv: [350], exxen: [500], puhutv: [342] },
  ag: { netflix: [213], exxen: [41, 42] },
  sirket: { exxen: [51] },
  kelime,
  logo: {},
};
// sağlayıcı numarası -> bulunduğu ülkeler
const bolgeler = {
  movie: new Map([[8, ["US", "TR", "DE"]], [175, ["DE", "FR"]], [15, ["US"]], [350, ["US", "AE"]], [500, ["TR"]]]),
  series: { 8: ["TR"], 15: ["JP", "US"], 500: ["TR"] },
};
const satirlar = satirlariKur(platformlar, turler, numaralar, BUGUN, bolgeler);
const bul = (id, type) => satirlar.find((s) => s.id === id && s.type === type);
const ulkeler = (s) => s.sorgular.filter((q) => q.watch_region).map((q) => [q.watch_region, q.with_watch_providers]);

test("80 satır var: 28 platform, 52 tür", () => {
  const say = (grup) => satirlar.filter((s) => s.grup === grup).length;
  assert.equal(satirlar.length, 80);
  assert.deepEqual([say("platform"), say("tur")], [28, 52]);
});

test("sıra: netflix film, netflix dizi, prime film ... tvplus dizi, tur-aksiyon film, tur-aksiyon dizi ... tur-zombi dizi", () => {
  const sira = satirlar.map((s) => `${s.id}:${s.type}`);
  const ciftler = (idler) => idler.flatMap((id) => [`${id}:movie`, `${id}:series`]);
  assert.deepEqual(sira, [
    ...ciftler(["netflix", "prime", "disney", "hbomax", "appletv", "hulu", "paramount", "peacock",
      "mubi", "tabii", "exxen", "gain", "puhutv", "tvplus"]),
    ...ciftler(["aksiyon", "animasyon", "belgesel", "bilim-kurgu", "biyografi", "gizem", "drama", "epik",
      "erotik", "fantastik", "genclik", "gerilim", "kara-film", "komedi", "korku", "macera", "muzikal",
      "suc", "psikolojik", "romantik", "savas", "spor", "tarihi", "vahsi-bati", "yerli", "zombi"]
      .map((ad) => `tur-${ad}`)),
  ]);
});

test("id+type çiftleri benzersiz, id'ler /^[a-z0-9-]+$/", () => {
  assert.equal(new Set(satirlar.map((s) => `${s.id}:${s.type}`)).size, satirlar.length);
  for (const s of satirlar) assert.match(s.id, /^[a-z0-9-]+$/);
});

test("platform sorgusu kiralık ve satılık içermez", () => {
  assert.deepEqual(bul("netflix", "series").sorgular[0], {
    watch_region: "TR",
    with_watch_providers: "8",
    with_watch_monetization_types: "flatrate|free|ads",
    include_adult: "false",
  });
  for (const s of satirlar.filter((s) => s.grup === "platform")) {
    assert.equal("yedekSorgular" in s, false);
    for (const q of s.sorgular) {
      if (q.with_watch_providers) {
        assert.equal(q.with_watch_monetization_types, "flatrate|free|ads");
        assert.ok(!Object.keys(q).some((k) => /date|vote_count/.test(k)));
      } else {
        assert.equal(q.watch_region, undefined);
      }
      assert.equal(q.include_adult, "false");
    }
  }
});

test("ülkeler birleşir: ülke başına tek sorgu, TR önce, sonrası alfabetik, numaralar | ile", () => {
  assert.deepEqual(ulkeler(bul("netflix", "movie")), [["TR", "8"], ["DE", "8|175"], ["FR", "175"], ["US", "8"]]);
  assert.deepEqual(ulkeler(bul("netflix", "series")), [["TR", "8"]]);
  assert.deepEqual(ulkeler(bul("hulu", "series")), [["JP", "15"], ["US", "15"]]);
  assert.deepEqual(ulkeler(bul("appletv", "movie")), [["AE", "350"], ["US", "350"]]);
});

test("kendi yapım sorgusu ülke sorgularından sonra gelir; yalnız yerli olmayanda tarih sınırı var", () => {
  assert.deepEqual(bul("netflix", "series").sorgular.at(-1),
    { with_networks: "213", "first_air_date.lte": BUGUN, include_adult: "false" });
  assert.equal(bul("netflix", "series").sorgular.length, 2);
  assert.deepEqual(bul("exxen", "series").sorgular[1], { with_networks: "41|42", include_adult: "false" });
  assert.deepEqual(bul("exxen", "movie").sorgular[1], { with_companies: "51", include_adult: "false" });
  assert.equal(bul("exxen", "series").yerli, true);
  const yabanciFilm = satirlariKur(platformlar, turler, { ...numaralar, sirket: { hulu: [7] } }, BUGUN, bolgeler)
    .find((s) => s.id === "hulu" && s.type === "movie");
  assert.deepEqual(yabanciFilm.sorgular.at(-1),
    { with_companies: "7", "primary_release_date.lte": BUGUN, include_adult: "false" });
});

test("hiçbir ülkede bulunmayan ya da numarası olmayan platform satırı yine durur", () => {
  for (const type of ["movie", "series"]) {
    assert.deepEqual([bul("gain", type).ad, bul("gain", type).sorgular], ["GAIN", []]);
    assert.deepEqual(bul("puhutv", type).sorgular, []);
  }
});

test("platform ayarında yalnız id, ad, yerli vardır", () => {
  for (const p of platformlar) assert.deepEqual(Object.keys(p), ["id", "ad", "yerli"]);
});

test("aksiyon dizi MACERA kelimelerini without_keywords ile dışlar", () => {
  const macera = ["adventure", "treasure hunt", "quest", "expedition", "survival", "pirate"]
    .map((ad) => kelime[ad]).join("|");
  const q = bul("tur-aksiyon", "series").sorgular[0];
  assert.equal(q.with_genres, "10759");
  assert.equal(q.without_keywords, macera);
  assert.equal(bul("tur-macera", "series").sorgular[0].with_keywords, macera);
  assert.equal(bul("tur-aksiyon", "movie").sorgular[0].without_keywords, undefined);
});

test("türlerde oy eşiği yok; ana ve son 60 gün sorgusu; enCok 5000, platformlarda null", () => {
  for (const s of satirlar.filter((s) => s.grup === "tur")) {
    assert.equal(s.enCok, 5000);
    assert.equal(s.yerli, s.id === "tur-yerli");
    assert.equal(s.sorgular.length, 2);
    const alan = s.type === "movie" ? "primary_release_date" : "first_air_date";
    const [ana, yeni] = s.sorgular;
    assert.equal(ana[`${alan}.lte`], BUGUN);
    assert.equal(ana[`${alan}.gte`], undefined);
    assert.deepEqual(yeni, { ...ana, [`${alan}.gte`]: "2026-11-02" });
    assert.equal(ana.include_adult, "false");
    assert.ok(!Object.keys(ana).some((k) => k.startsWith("vote_count")));
  }
  assert.equal(bul("tur-yerli", "movie").sorgular[0].with_origin_country, "TR");
  for (const s of satirlar.filter((s) => s.grup === "platform")) assert.equal(s.enCok, null);
});

test("numaralar.json'da bulunmayan kelime adıyla hata verir", () => {
  const eksik = { ...numaralar, kelime: { ...kelime } };
  delete eksik.kelime["film noir"];
  assert.throws(() => satirlariKur(platformlar, turler, eksik, BUGUN, bolgeler), /film noir/);
});

test("stüdyo sorgusu yalnız Türkiye'de olan platformun film satırında kurulur", () => {
  const kur = satirlariKur(platformlar, turler, { ...numaralar, studyo: { netflix: [1, 2], appletv: [3] } }, BUGUN, bolgeler);
  const studyo = (id, type) => kur.find((s) => s.id === id && s.type === type).studyo;
  const { studyo: film, sorgular } = kur.find((s) => s.id === "netflix" && s.type === "movie");
  assert.deepEqual(film, { ...sorgular[0], with_companies: "1|2" });
  assert.equal(film.watch_region, "TR");
  assert.deepEqual([studyo("netflix", "series"), studyo("appletv", "movie"), studyo("hulu", "movie")], [null, null, null]);
});
