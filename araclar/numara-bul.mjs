// TMDB numaralarını adıyla bulur. Kelimeleri numaralar.json'a yazar; yayımcı, ağ ve şirket
// adaylarını yalnızca ekrana döker, seçim elle yapılır.
// Kullanım: node --env-file=.env araclar/numara-bul.mjs
import { readFile, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { tmdbIstemcisi } from "../src/tmdb.mjs";
import { turler } from "../ayar/turler.mjs";

const YAYIMCILAR = ["Netflix", "Amazon Prime Video", "Prime Video", "Disney Plus", "Disney+", "HBO Max", "Max",
  "Apple TV", "Apple TV+", "Apple TV Plus", "Hulu", "Paramount Plus", "Paramount+", "Peacock", "MUBI",
  "tabii", "Exxen", "GAIN", "puhutv", "TV+", "Turkcell"];
const YAPIMCILAR = ["tabii", "Exxen", "GAIN", "GAİN"]; // kendi yapımları aranacak şirket ve ağ adları
const NUMARALAR = new URL("../ayar/numaralar.json", import.meta.url);

if (!process.env.TMDB_KEY) {
  console.error("TMDB_KEY yok. .env dosyasına TMDB_KEY=... yazıp `node --env-file=.env araclar/numara-bul.mjs` ile çalıştırın.");
  process.exit(1);
}
const tmdb = tmdbIstemcisi({ anahtar: process.env.TMDB_KEY });

// Ad, aranan sözcüğü bütün olarak içeriyor mu ("GAIN" evet, "Again" hayır).
const eslesir = (ad, aranan) =>
  new RegExp(`(^|[^\\p{L}\\p{N}])${aranan.replace(/[+.]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "iu").test(ad);

async function ornekler(tur, parametreler) {
  const sonuc = await tmdb.al(`/discover/${tur}`, { ...parametreler, sort_by: "popularity.desc", include_adult: "false" });
  const adlar = (sonuc?.results ?? []).slice(0, 5).map((o) => o.title ?? o.name);
  return adlar.join("; ") || "(yok)";
}

async function yayimcilar() {
  for (const bolge of ["TR", "US"]) {
    for (const tur of ["movie", "tv"]) {
      console.log(`\n== Yayımcılar: ${bolge} ${tur}`);
      const liste = await tmdb.al(`/watch/providers/${tur}`, { watch_region: bolge });
      for (const y of liste?.results ?? []) {
        if (!YAYIMCILAR.some((a) => eslesir(y.provider_name, a))) continue;
        const ilk = await ornekler(tur, {
          watch_region: bolge,
          with_watch_providers: y.provider_id,
          with_watch_monetization_types: "flatrate|free|ads",
        });
        console.log(`${y.provider_name} | ${y.provider_id} | ${y.logo_path}\n    ${ilk}`);
      }
    }
  }
}

async function sirketler() {
  for (const ad of YAPIMCILAR) {
    console.log(`\n== Şirket: ${ad}`);
    const sonuc = await tmdb.al("/search/company", { query: ad });
    for (const s of (sonuc?.results ?? []).filter((s) => eslesir(s.name, ad)).slice(0, 15)) {
      console.log(`${s.name} | ${s.id} | ${s.origin_country ?? ""}\n    ${await ornekler("movie", { with_companies: s.id })}`);
    }
  }
}

// Ağlar için arama uç noktası yok; günlük dışa aktarım dosyası okunur (anahtar istemez).
async function agListesi() {
  for (const gerigun of [0, 1]) {
    const gun = new Date(Date.now() - gerigun * 86_400_000);
    const iki = (n) => String(n).padStart(2, "0");
    const tarih = `${iki(gun.getUTCMonth() + 1)}_${iki(gun.getUTCDate())}_${gun.getUTCFullYear()}`;
    const yanit = await fetch(`https://files.tmdb.org/p/exports/tv_network_ids_${tarih}.json.gz`);
    if (!yanit.ok) continue;
    const metin = gunzipSync(Buffer.from(await yanit.arrayBuffer())).toString("utf8");
    return metin.split("\n").filter(Boolean).map((satir) => JSON.parse(satir));
  }
  throw new Error("Ağ listesi dosyası bulunamadı (bugün ve dün denendi).");
}

async function aglar() {
  const liste = await agListesi();
  for (const ad of YAPIMCILAR) {
    console.log(`\n== Ağ: ${ad}`);
    for (const a of liste.filter((a) => eslesir(a.name, ad)).slice(0, 15)) {
      console.log(`${a.name} | ${a.id}\n    ${await ornekler("tv", { with_networks: a.id })}`);
    }
  }
}

async function kelimeAra(ad) {
  for (let sayfa = 1, toplam = 1; sayfa <= Math.min(toplam, 20); sayfa++) {
    const sonuc = await tmdb.al("/search/keyword", { query: ad, page: sayfa });
    const bulunan = sonuc?.results.find((k) => k.name.toLowerCase() === ad);
    if (bulunan) return bulunan.id;
    toplam = sonuc?.total_pages ?? 0;
  }
  return null;
}

async function kelimeler() {
  const adlar = new Set(turler.flatMap((t) => [t.film, t.dizi])
    .flatMap((s) => [...(s.kelimeler ?? []), ...(s.haric ?? [])]));
  const bulunan = {};
  const eksik = [];
  for (const ad of adlar) {
    const numara = await kelimeAra(ad);
    if (numara === null) eksik.push(ad);
    else bulunan[ad] = numara;
  }
  const numaralar = JSON.parse(await readFile(NUMARALAR, "utf8"));
  numaralar.kelime = bulunan;
  await writeFile(NUMARALAR, `${JSON.stringify(numaralar, null, 2)}\n`);
  console.log(`\n== Kelimeler: ${Object.keys(bulunan).length} numara numaralar.json dosyasına yazıldı.`);
  console.log(`Birebir bulunamayan: ${eksik.join(", ") || "yok"}`);
}

await kelimeler();
await yayimcilar();
await sirketler();
await aglar();
