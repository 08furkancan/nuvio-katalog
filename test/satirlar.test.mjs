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
  saglayici: {
    netflix: { TR: 8, US: 9 },
    hulu: { TR: 14, US: 15 },
    appletv: { TR: 350, US: 351 },
    exxen: { TR: 500 },
  },
  ag: { exxen: [41, 42] },
  sirket: { exxen: [51] },
  kelime,
  logo: {},
};
const satirlar = satirlariKur(platformlar, turler, numaralar, BUGUN);
const bul = (id, type) => satirlar.find((s) => s.id === id && s.type === type);

test("81 satır var: 28 platform, 1 seri, 52 tür", () => {
  const say = (grup) => satirlar.filter((s) => s.grup === grup).length;
  assert.equal(satirlar.length, 81);
  assert.deepEqual([say("platform"), say("seri"), say("tur")], [28, 1, 52]);
});

test("sıra: netflix film, netflix dizi, prime film ... seri-filmler, tur-aksiyon film, tur-aksiyon dizi ... tur-zombi dizi", () => {
  const sira = satirlar.map((s) => `${s.id}:${s.type}`);
  const ciftler = (idler) => idler.flatMap((id) => [`${id}:movie`, `${id}:series`]);
  assert.deepEqual(sira, [
    ...ciftler(["netflix", "prime", "disney", "hbomax", "appletv", "hulu", "paramount", "peacock",
      "mubi", "tabii", "exxen", "gain", "puhutv", "tvplus"]),
    "seri-filmler:movie",
    ...ciftler(["aksiyon", "animasyon", "belgesel", "bilim-kurgu", "biyografi", "gizem", "drama", "epik",
      "erotik", "fantastik", "genclik", "gerilim", "kara-film", "komedi", "korku", "macera", "muzikal",
      "suc", "psikolojik", "romantik", "savas", "spor", "tarihi", "vahsi-bati", "yerli", "zombi"]
      .map((ad) => `tur-${ad}`)),
  ]);
  const seri = bul("seri-filmler", "movie");
  assert.deepEqual([seri.ad, seri.grup, seri.sorgular, seri.yedekSorgular], ["Seri Filmler", "seri", [], []]);
});

test("id+type çiftleri benzersiz, id'ler /^[a-z0-9-]+$/", () => {
  assert.equal(new Set(satirlar.map((s) => `${s.id}:${s.type}`)).size, satirlar.length);
  for (const s of satirlar) assert.match(s.id, /^[a-z0-9-]+$/);
});

test("platform sorgusu kiralık ve satılık içermez", () => {
  assert.deepEqual(bul("netflix", "movie").sorgular, [{
    watch_region: "TR",
    with_watch_providers: "8",
    with_watch_monetization_types: "flatrate|free|ads",
    include_adult: "false",
  }]);
  for (const s of satirlar.filter((s) => s.grup === "platform")) {
    for (const q of [...s.sorgular, ...s.yedekSorgular]) {
      if (q.with_watch_providers) {
        assert.equal(q.with_watch_monetization_types, "flatrate|free|ads");
        assert.ok(["TR", "US"].includes(q.watch_region));
      } else {
        assert.equal(q.watch_region, undefined);
      }
      assert.equal(q.include_adult, "false");
      assert.ok(!Object.keys(q).some((k) => /date|vote_count/.test(k)));
    }
  }
});

test("hulu yalnız US ile sorgulanır", () => {
  for (const type of ["movie", "series"]) {
    const s = bul("hulu", type);
    assert.deepEqual(s.sorgular.map((q) => [q.watch_region, q.with_watch_providers]), [["US", "15"]]);
    assert.deepEqual(s.yedekSorgular, []);
  }
});

test("appletv: sorgular TR, yedekSorgular US", () => {
  const s = bul("appletv", "series");
  assert.deepEqual(s.sorgular.map((q) => [q.watch_region, q.with_watch_providers]), [["TR", "350"]]);
  assert.deepEqual(s.yedekSorgular.map((q) => [q.watch_region, q.with_watch_providers]), [["US", "351"]]);
});

test("exxen dizi: sağlayıcı ve with_networks ayrı sorgular", () => {
  const dizi = bul("exxen", "series");
  assert.equal(dizi.yerli, true);
  assert.equal(dizi.sorgular.length, 2);
  assert.equal(dizi.sorgular[0].with_watch_providers, "500");
  assert.deepEqual(dizi.sorgular[1], { with_networks: "41|42", include_adult: "false" });
  assert.deepEqual(bul("exxen", "movie").sorgular[1], { with_companies: "51", include_adult: "false" });
});

test("numarası olmayan platform yine satır olarak durur, sorgusu boştur", () => {
  for (const type of ["movie", "series"]) {
    const s = bul("gain", type);
    assert.deepEqual([s.ad, s.sorgular, s.yedekSorgular], ["GAIN", [], []]);
  }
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

test("türlerde vote_count.gte 10, tur-yerli'de 1, enCok 5000; platformlarda enCok null", () => {
  for (const s of satirlar.filter((s) => s.grup === "tur")) {
    assert.equal(s.enCok, 5000);
    assert.equal(s.yerli, s.id === "tur-yerli");
    assert.equal(s.sorgular.length, 1);
    assert.equal(s.sorgular[0]["vote_count.gte"], s.id === "tur-yerli" ? 1 : 10);
    assert.equal(s.sorgular[0].include_adult, "false");
  }
  assert.equal(bul("tur-yerli", "movie").sorgular[0].with_origin_country, "TR");
  for (const s of satirlar.filter((s) => s.grup === "platform")) assert.equal(s.enCok, null);
});

test("gelecek tarihli yapım türlere girmez", () => {
  for (const s of satirlar.filter((s) => s.grup === "tur")) {
    const alan = s.type === "movie" ? "primary_release_date.lte" : "first_air_date.lte";
    assert.equal(s.sorgular[0][alan], BUGUN);
  }
});

test("numaralar.json'da bulunmayan kelime adıyla hata verir", () => {
  const eksik = { ...numaralar, kelime: { ...kelime } };
  delete eksik.kelime["film noir"];
  assert.throws(() => satirlariKur(platformlar, turler, eksik, BUGUN), /film noir/);
});
