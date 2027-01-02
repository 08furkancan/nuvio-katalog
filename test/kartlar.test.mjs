import { test } from "node:test";
import assert from "node:assert/strict";
import { kartKoleksiyonlari, YENI_GUN } from "../ayar/kartlar.mjs";
import oduller from "../ayar/oduller.json" with { type: "json" };
import { kartlariCek, yeniKazananlar } from "../src/kartlar.mjs";
import { koleksiyonlariYap } from "../src/koleksiyon.mjs";

const BUGUN = "2027-03-01";
const film = (id, ek = {}) => ({
  id, title: `Film ${id}`, name: `Dizi ${id}`, original_language: "en", overview: "Konu",
  poster_path: `/${id}.jpg`, release_date: "2001-01-01", first_air_date: "2001-01-01",
  popularity: 100000 - id, genre_ids: [], ...ek,
});

// discover: (parametreler) -> sonuçlar; ayrinti: (no, dil) -> yanıt ya da null.
function sahte({ discover = () => [film(1)], ayrinti = (no) => film(no) } = {}) {
  const cagrilar = [];
  return {
    cagrilar,
    al: async (yol, p) => {
      cagrilar.push([yol, p]);
      if (yol.startsWith("/discover/")) {
        const hepsi = discover(p);
        return { results: hepsi.slice((p.page - 1) * 20, p.page * 20), total_pages: Math.ceil(hepsi.length / 20) };
      }
      return ayrinti(Number(yol.split("/")[2]), p.language);
    },
  };
}

const cek = (kart, ek = {}) => kartlariCek({
  tmdb: sahte(), koleksiyonlar: [{ id: "k", title: "K", kartlar: [{ ad: "A", ...kart }] }], oduller: {},
  trendler: { movie: new Map(), series: new Map() }, turAdlari: { movie: new Map(), series: new Map() },
  bugun: BUGUN, ...ek,
});

test("trend kartı trend sırasının tamamını ayrıntıyla kurar, bellekte olanı yeniden istemez", async () => {
  const tmdb = sahte({ ayrinti: (no) => (no === 3 ? null : film(no)) });
  const bellek = new Map([["movie:2", { tmdb: 2, type: "movie" }]]);
  const [sonuc] = await cek({ film: { trend: true } }, {
    tmdb, bellek, trendler: { movie: new Map([[5, 0], [2, 1], [3, 2], [1, 3]]), series: new Map() },
  });
  assert.deepEqual(sonuc.ogeler.map((o) => o.tmdb), [5, 2, 1]);
  assert.deepEqual(tmdb.cagrilar.map(([yol]) => yol).sort(), ["/movie/1", "/movie/3", "/movie/5"]);
});

test("sorgu kartı popülerlik sırasındadır, en çok 300 içerik, film önce, tarih üst sınırı bugündür", async () => {
  const tmdb = sahte({ discover: () => Array.from({ length: 400 }, (_, i) => film(i + 1)) });
  const sonuc = await cek({ film: { sorgu: { q: 1 } }, dizi: { sorgu: { "first_air_date.lte": "1999-12-31" } } }, { tmdb });
  assert.deepEqual(sonuc.map((s) => [s.type, s.ad, s.ogeler.length]), [["movie", "A", 300], ["series", "A", 300]]);
  assert.equal(sonuc[0].ogeler[0].tmdb, 1);
  const istek = (yol) => tmdb.cagrilar.find(([y]) => y === yol)[1];
  assert.equal(istek("/discover/movie")["primary_release_date.lte"], BUGUN);
  assert.equal(istek("/discover/movie").include_adult, "false");
  assert.equal(istek("/discover/movie").sort_by, "popularity.desc");
  assert.equal(istek("/discover/tv")["first_air_date.lte"], "1999-12-31");
});

test("yeni kartı son YENI_GUN günü ister, gelecekteki üst sınır bugüne çekilir", async () => {
  const tmdb = sahte();
  await cek({ film: { sorgu: { "primary_release_date.lte": "2029-12-31" }, yeni: true } }, { tmdb });
  const [, p] = tmdb.cagrilar[0];
  assert.equal(p["primary_release_date.lte"], BUGUN);
  assert.equal(p["primary_release_date.gte"], new Date(Date.parse(BUGUN) - YENI_GUN * 86400000).toISOString().slice(0, 10));
});

test("puan kartı 500 içerik çekip ağırlıklı puana göre 300 verir", async () => {
  // TMDB sırası ham puandır: başta az oylu tam puanlılar, popülerliği en düşük içerik ağırlıklıda birinci.
  const hepsi = [
    film(1, { vote_average: 10, vote_count: 10 }),
    film(900, { vote_average: 9, vote_count: 5000, popularity: 1 }),
    ...Array.from({ length: 600 }, (_, i) => film(i + 2, { vote_average: 7, vote_count: 400 })),
  ];
  const tmdb = sahte({ discover: () => hepsi });
  const [{ ogeler }] = await cek({ film: { sorgu: {}, sira: "puan" } }, { tmdb });
  assert.equal(ogeler.length, 300);
  assert.deepEqual(ogeler.slice(0, 3).map((o) => o.tmdb), [900, 2, 3]);
  assert.ok(tmdb.cagrilar.every(([, p]) => p.sort_by === "vote_average.desc"));
  assert.equal(tmdb.cagrilar.length, 25);
});

const LISTE = { a: { type: "movie", nolar: [1, 2, 3] }, "oscar-film": { type: "movie", nolar: [3, 4] } };
const TARIH = { 1: "1990-01-01", 3: "2020-05-05", 4: "2010-01-01", 7: "2027-02-02" };
const odulTmdb = () => sahte({
  ayrinti: (no, dil) => (no === 2 ? null : film(no, {
    release_date: TARIH[no], genres: [{ id: 9 }], overview: no === 4 && dil === "tr-TR" ? "" : `${dil} konu`,
  })),
});

test("ödül kartı yeniden eskiye dizilir, 404 atlanır, Türkçe yoksa İngilizce yazılır", async () => {
  const [{ ogeler }] = await cek({ film: { oduller: ["a", "oscar-film"] } }, {
    tmdb: odulTmdb(), oduller: LISTE, turAdlari: { movie: new Map([[9, "Dram"]]), series: new Map() },
  });
  assert.deepEqual(ogeler.map((o) => o.tmdb), [3, 4, 1]);
  assert.deepEqual([ogeler[1].konu, ogeler[0].konu, ogeler[0].turler], ["en-US konu", "tr-TR konu", ["Dram"]]);
});

const baglama = (qid, alan, no) => ({ odul: { value: `http://www.wikidata.org/entity/${qid}` }, [alan]: { value: String(no) } });

test("Wikidata'daki yeni kazananlar sabit listeye eklenir", async () => {
  const adresler = [];
  const getir = async (adres) => {
    adresler.push(decodeURIComponent(adres));
    return Response.json({ results: { bindings: [
      baglama("Q102427", "film", 7), baglama("Q102427", "film", 3), baglama("Q989438", "dizi", 8),
    ] } });
  };
  assert.deepEqual(await yeniKazananlar(getir), {
    "oscar-film": { movie: [3, 7], series: [] }, "emmy-drama": { movie: [], series: [8] },
  });
  assert.match(adresler[0], /wd:Q102427[\s\S]*2027-01-01T00:00:00Z/);
  const [{ ogeler }] = await cek({ film: { oduller: ["oscar-film"] } }, { tmdb: odulTmdb(), oduller: LISTE, getir });
  assert.deepEqual(ogeler.map((o) => o.tmdb), [7, 3, 4]);
});

test("Wikidata hatasında bildirilir ve sabit listeyle sürülür", async () => {
  const kotuler = [
    async () => new Response("", { status: 500 }),
    async () => { throw new DOMException("süre aşımı", "TimeoutError"); },
    async () => Response.json({}),
  ];
  for (const getir of kotuler) {
    const notlar = [];
    const [{ ogeler }] = await cek({ film: { oduller: ["oscar-film"] } }, {
      tmdb: odulTmdb(), oduller: LISTE, getir, bildir: (n) => notlar.push(n),
    });
    assert.deepEqual(ogeler.map((o) => o.tmdb), [3, 4]);
    assert.match(notlar.join(), /Wikidata/);
  }
});

test("bir kartın TMDB hatası yutulmaz", async () => {
  const tmdb = { al: async () => { throw new Error("HTTP 500"); } };
  await assert.rejects(cek({ film: { sorgu: {} } }, { tmdb }), /HTTP 500/);
  await assert.rejects(cek({ film: { oduller: ["a"] } }, { tmdb, oduller: LISTE }), /HTTP 500/);
});

const kartlar = kartKoleksiyonlari.flatMap((k) => k.kartlar);

test("ayar: kart adları tekil ve adreste güvenli, her kartın kaynağı var", () => {
  assert.equal(new Set(kartlar.map((k) => k.ad)).size, kartlar.length);
  for (const kart of kartlar) {
    assert.doesNotMatch(kart.ad, /[/\\?%#&:*"<>|]/, kart.ad);
    assert.ok(kart.film || kart.dizi, kart.ad);
  }
});

test("ayar: ödül kimlikleri oduller.json'dadır ve türü doğrudur", () => {
  for (const kart of kartlar) {
    for (const [alan, type] of [["film", "movie"], ["dizi", "series"]]) {
      for (const ad of kart[alan]?.oduller ?? []) assert.equal(oduller[ad]?.type, type, `${kart.ad}: ${ad}`);
    }
  }
});

test("ayar: klasör kimlikleri koleksiyonlar arasında tekildir", () => {
  const metalar = new Map(kartlar.flatMap(({ ad }) =>
    ["movie", "series"].map((type) => [`${type}:${ad}`, [{ poster: "p" }]])));
  const kimlikler = koleksiyonlariYap([], { numaralar: {}, kartKoleksiyonlari, kartMetalari: metalar })
    .flatMap((k) => k.folders).map((f) => f.id);
  assert.equal(kimlikler.length, kartlar.length);
  assert.equal(new Set(kimlikler).size, kimlikler.length);
  for (const id of kimlikler) assert.match(id, /^[a-z0-9-]+$/);
});
