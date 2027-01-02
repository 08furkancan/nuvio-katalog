import { test } from "node:test";
import assert from "node:assert/strict";
import { sayfaYap } from "../src/sayfa.mjs";

const json = JSON.stringify([{ title: `</textarea><script>alert("x")</script> & &amp;` }]);
const html = sayfaYap({ koleksiyonJson: json, guncelleme: "2027-01-01" });
const geriCevir = (m) => m.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&amp;", "&");

test("sayfa TMDB cümlesini ve JustWatch notunu aynen içerir", () => {
  assert.ok(html.includes("This product uses the TMDB API but is not endorsed or certified by TMDB."));
  assert.ok(html.includes("Platform verisi: JustWatch"));
});

test("koleksiyon metni sayfada HTML'den kaçırılmıştır", () => {
  const icerik = html.match(/<textarea id="kutular"[^>]*>([\s\S]*?)<\/textarea>/)[1];
  assert.equal(icerik.includes("<"), false);
  assert.equal(geriCevir(icerik), json);
  assert.equal(html.split("<script").length, 2);
});

test("sayfa manifest adresini kendi konumundan hesaplar", () => {
  assert.ok(html.includes('new URL("manifest.json", location.href)'));
});

test("sayfada adımlar, uyarı, Cinemeta adresi ve güncelleme tarihi vardır", () => {
  const uyari = "Bu işlem mevcut koleksiyonlarının yerine geçer. Varsa önce dışa aktar.";
  assert.ok(html.indexOf(uyari) > 0 && html.indexOf(uyari) < html.indexOf('id="kutular"'));
  assert.ok(html.includes("https://v3-cinemeta.strem.io/manifest.json"));
  assert.ok(html.includes("4. Platform ve seri kartları (İsteğe bağlı)"));
  assert.ok(html.includes("<strong>Film Serileri</strong>"));
  assert.ok(html.includes("yeni eklenen serilerin kartını görmek için metni yeniden kopyalamak gerekir"));
  assert.ok(html.includes("Kart metnini kopyala"));
  assert.ok(html.includes("2027-01-01"));
});

test("dış dosya yüklenmez", () => {
  assert.doesNotMatch(html, /<link\b|\ssrc=|@import|url\(/);
});

// Sayfa betiğini sahte bir belgeyle çalıştırır.
async function betigiCalistir(clipboard) {
  const ogeler = {};
  const oge = (id) => (ogeler[id] ??= { id, value: "", textContent: "", secildi: false, focus() {}, select() { this.secildi = true; }, setSelectionRange() {} });
  const dugmeler = ["manifest", "cinemeta", "kutular"].map((hedef) => ({
    dataset: { hedef },
    addEventListener(_, f) { this.tikla = f; },
  }));
  const belge = { getElementById: oge, querySelectorAll: () => dugmeler };
  const betik = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  new Function("document", "location", "navigator", betik)(belge, { href: "https://ornek.test/katalog/" }, { clipboard });
  for (const d of dugmeler) await d.tikla();
  return ogeler;
}

test("kopyala düğmesi panoya yazar", async () => {
  const yazilan = [];
  const ogeler = await betigiCalistir({ writeText: async (m) => yazilan.push(m) });
  assert.equal(ogeler.manifest.value, "https://ornek.test/katalog/manifest.json");
  assert.equal(yazilan[0], "https://ornek.test/katalog/manifest.json");
  assert.equal(yazilan.length, 3);
});

test("pano çalışmazsa metin seçilir", async () => {
  for (const clipboard of [undefined, { writeText: async () => { throw new Error("izin yok"); } }]) {
    const ogeler = await betigiCalistir(clipboard);
    assert.ok(ogeler.manifest.secildi && ogeler.cinemeta.secildi && ogeler.kutular.secildi);
    assert.match(ogeler["manifest-durum"].textContent, /seçildi/);
  }
});
