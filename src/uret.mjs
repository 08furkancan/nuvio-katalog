// Ana program: satırları çeker, kimlikleri çözer, korumayı uygular ve yayın klasörünü yazar.
import { appendFile, cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tekPlatformaYerlestir } from "./yerlestir.mjs";
import { platformlar as ayarPlatformlar } from "../ayar/platformlar.mjs";
import { turler as ayarTurler } from "../ayar/turler.mjs";
import ayarNumaralar from "../ayar/numaralar.json" with { type: "json" };
import ayarOduller from "../ayar/oduller.json" with { type: "json" };
import { kartKoleksiyonlari as ayarKartlar } from "../ayar/kartlar.mjs";
import ayarSeriListesi from "../ayar/seri-listesi.json" with { type: "json" };
import { oneCikanlar } from "../ayar/one-cikan.mjs";
import { tmdbIstemcisi } from "./tmdb.mjs";
import { satirlariKur } from "./satirlar.mjs";
import { bolgeleriAl, konulariTamamla, satiriCek, trendAl, turAdlariniAl } from "./cek.mjs";
import { kimlikDefteri } from "./kimlik.mjs";
import { serileriCek } from "./seriler.mjs";
import { kararVer, oncekiYayin } from "./koruma.mjs";
import { KART_KATALOGU, manifestYap, metaYap, satirYaz, seriYaz, siralamaYaz } from "./yayin.mjs";
import { kartlariCek } from "./kartlar.mjs";
import { koleksiyonMetni, koleksiyonlariYap } from "./koleksiyon.mjs";
import { sayfaYap } from "./sayfa.mjs";
import { SIRALAMALAR, sekmeler, siralamalariYap, trendleBaslat } from "./siralama.mjs";

// Platform satırlarının içerik kuralı değişince artırılır: o gece eski sayılarla kıyaslanıp eski liste korunmaz.
const PLATFORM_KURALI = 3;
// Sıralama dosyalarının kuralı: eski yayında bu sürüm yoksa korunan satırın sekmeleri okunmaz, yeniden kurulur.
const SIRALAMA_SURUMU = 1;
const AZ_ICERIK = 20;
const AZ_SERI = 500;
// Bundan az içerikli kart gösterilmez ve ilk kez yazılmaz.
const AZ_KART = 10;
const KART_KLASORU = fileURLToPath(new URL("../ayar/kart", import.meta.url));
const TUR_EKI = { movie: "film", series: "dizi" };

async function anahtarTara(kok, anahtar) {
  for (const girdi of await readdir(kok, { recursive: true, withFileTypes: true })) {
    if (!girdi.isFile()) continue;
    if ((await readFile(join(girdi.parentPath, girdi.name), "utf8")).includes(anahtar)) {
      // Sızan çıktı yayınlanabilecek yerde bırakılmaz.
      await rm(kok, { recursive: true, force: true });
      throw new Error("Çıktıda TMDB anahtarı bulundu, yayın klasörü silindi");
    }
  }
}

export async function uret({
  tmdb, getir, cikti, durum, siteKoku, bugun, anahtar, bildir = () => {},
  platformlar = ayarPlatformlar, turler = ayarTurler, numaralar = ayarNumaralar,
  seriListesi = ayarSeriListesi, oneCikan = oneCikanlar,
  kartKoleksiyonlari = ayarKartlar, oduller = ayarOduller,
}) {
  const satirlar = satirlariKur(platformlar, turler, numaralar, bugun, await bolgeleriAl(tmdb));
  const onceki = oncekiYayin({ kok: siteKoku, yayinlandi: durum.yayinlandi, getir });
  const eskiKimlikler = await onceki.kimlikler();

  const turAdlari = {
    movie: await turAdlariniAl(tmdb, "movie"),
    series: await turAdlariniAl(tmdb, "series"),
  };
  const trendler = { movie: await trendAl(tmdb, "movie"), series: await trendAl(tmdb, "series") };
  const ogeler = new Map();
  const bellek = new Map();
  const kapsamlar = new Map();
  for (const satir of satirlar) {
    const kapsam = new Map();
    const liste = await satiriCek(tmdb, satir, turAdlari[satir.type], bellek, kapsam);
    if (satir.grup === "platform") kapsamlar.set(satir, kapsam);
    ogeler.set(satir, liste);
    if (satir.grup === "platform") bildir(`${satir.ad} (${TUR_EKI[satir.type]}): ${liste.length} içerik`);
  }
  const platformSatirlari = [...kapsamlar.keys()];
  tekPlatformaYerlestir(platformSatirlari.map((s) => ({
    type: s.type, ogeler: ogeler.get(s), kapsam: kapsamlar.get(s),
    ulkeSayisi: s.sorgular.filter((q) => q.watch_region).length,
  }))).forEach((liste, i) => {
    const satir = platformSatirlari[i];
    ogeler.set(satir, liste);
    bildir(`Yerleşti: ${satir.ad} (${TUR_EKI[satir.type]}): ${liste.length} içerik`);
  });
  bildir(`Satırlar çekildi: ${ogeler.size}/${satirlar.length}`);
  if (![...ogeler.values()].some((o) => o.length)) throw new Error("Bütün satırlar boş döndü, yayın yapılmadı");

  // Kartlar platform yerleştirmesine ve seri adaylarına katılmaz.
  const kartListeleri = await kartlariCek({
    tmdb, koleksiyonlar: kartKoleksiyonlari, oduller, trendler, turAdlari, bellek, bugun, getir, bildir,
  });
  const kartOgeleri = kartListeleri.flatMap((k) => k.ogeler);
  bildir(`Kart listeleri çekildi: ${kartListeleri.length}`);

  // Yerliler önce çözülür: Cinemeta denetimi aynı içeriğin bütün satırlardaki kimliğini belirler.
  const defter = kimlikDefteri({ tmdb, getir, eski: eskiKimlikler, bugun, bildir });
  const topla = (yerli) => satirlar.filter((s) => s.yerli === yerli).flatMap((s) => ogeler.get(s) ?? []);
  const kimlikler = new Map(await defter.coz(topla(true), { yerli: true }));
  const coz = async (liste) => {
    for (const [anahtarAdi, id] of await defter.coz(liste, { yerli: false })) kimlikler.set(anahtarAdi, id);
  };
  await coz(topla(false));
  await coz(kartOgeleri);

  const filmler = new Map([...ogeler.values()].flat().filter((o) => o.type === "movie").map((o) => [o.tmdb, o]));
  const birlesim = (...listeler) => [...new Set(listeler.flat())].sort((a, b) => a - b);
  const eskiSeriler = new Set(durum.seriler ?? []);
  const sabit = birlesim([...eskiSeriler], durum.seriKartlari ?? []);
  const seriler = await serileriCek({
    tmdb, defter, filmler: [...filmler.values()], turAdlari: turAdlari.movie, bugun, sabit, liste: seriListesi,
  });
  const seriFilmleri = seriler.flatMap((s) => s.filmler);
  await coz(seriFilmleri);
  const kartlar = seriler.filter((s) => s.secili);
  bildir(`Seri kartı: ${kartlar.length}`);
  await konulariTamamla(tmdb, [...ogeler.values(), seriFilmleri, kartOgeleri].flat(), bildir);

  // Aynı kimliğe düşen içeriklerden ilki kalır, sıra korunur.
  const metalar = (liste) => {
    const tekil = new Map();
    for (const oge of liste) {
      const id = kimlikler.get(`${oge.type}:${oge.tmdb}`);
      if (!tekil.has(id)) tekil.set(id, metaYap(oge, id));
    }
    return [...tekil.values()];
  };

  const yayin = [];
  const kayitlar = {};
  const notlar = [];
  const gorunen = new Map(); // "type:platformId" -> gösterilecek sekmeler
  if (kartlar.length < AZ_SERI) notlar.push(`UYARI: Seri kartı: ${kartlar.length}`);
  for (const satir of satirlar) {
    const liste = ogeler.get(satir);
    const anahtarAdi = `${satir.type}:${satir.id}`;
    let metas = metalar(satir.grup === "platform"
      ? trendleBaslat(liste, trendler[satir.type], oneCikan.get(anahtarAdi))
      : liste);
    const yeni = metas.length;
    const kiyasla = durum.yayinlandi && (satir.grup !== "platform" || durum.platformKurali === PLATFORM_KURALI);
    const { koru, kayit } = kararVer(yeni, kiyasla ? durum.satirlar[anahtarAdi] : undefined);
    const ad = `${satir.ad} (${TUR_EKI[satir.type]})`;
    if (koru) {
      metas = await onceki.satir(satir.type, satir.id);
      notlar.push(`KORUNDU: ${ad}: yeni liste ${yeni}, eski ${metas.length} içerik yayında (${kayit.kucukGece}. gece)`);
    }
    if (metas.length < AZ_ICERIK) notlar.push(`UYARI: ${ad}: ${metas.length} içerik`);
    kayitlar[anahtarAdi] = kayit;
    // Sekme dosyaları boş olsa da her gece yazılır: eski koleksiyon metni 404 almasın.
    let siralamalar;
    if (satir.grup === "platform") {
      const eskiden = koru && durum.siralama === SIRALAMA_SURUMU;
      const listeler = !eskiden && siralamalariYap(liste, { trend: trendler[satir.type], bugun });
      siralamalar = {};
      for (const sira of SIRALAMALAR) {
        siralamalar[sira] = eskiden ? await onceki.satir(satir.type, satir.id, sira) : metalar(listeler[sira]);
      }
      gorunen.set(anahtarAdi, sekmeler(siralamalar));
    }
    yayin.push({ satir, metas, siralamalar });
  }

  // Yayınlanmış kart hiç kaybolmaz: ayardan çıkarılanın da eski listesi yazılır.
  const kartYayini = [];
  const kartKayitlari = {};
  const kartMetalari = new Map(); // "type:ad" -> koleksiyon metninde gösterilecek liste
  for (const { type, ad, ogeler: liste } of kartListeleri) {
    const anahtarAdi = `${type}/${ad}`;
    const eski = durum.kartlar?.[anahtarAdi];
    let metas = metalar(liste);
    if (!eski && metas.length < AZ_KART) continue;
    const yeni = metas.length;
    const { koru, kayit } = kararVer(yeni, durum.yayinlandi ? eski : undefined);
    if (koru) {
      metas = await onceki.satir(type, KART_KATALOGU, ad);
      notlar.push(`KORUNDU: Kart ${ad} (${TUR_EKI[type]}): yeni liste ${yeni}, eski ${metas.length} içerik yayında (${kayit.kucukGece}. gece)`);
    }
    kartKayitlari[anahtarAdi] = kayit;
    kartYayini.push({ type, ad, metas });
    if (metas.length >= AZ_KART) kartMetalari.set(`${type}:${ad}`, metas);
  }
  const istenen = new Set(kartListeleri.map((k) => `${k.type}/${k.ad}`));
  for (const [anahtarAdi, kayit] of Object.entries(durum.kartlar ?? {})) {
    if (istenen.has(anahtarAdi)) continue;
    const [type, ad] = anahtarAdi.split("/");
    kartKayitlari[anahtarAdi] = kayit;
    kartYayini.push({ type, ad, metas: await onceki.satir(type, KART_KATALOGU, ad) });
  }

  await rm(cikti, { recursive: true, force: true });
  await mkdir(join(cikti, "durum"), { recursive: true });
  const yaz = (yol, metin) => writeFile(join(cikti, yol), metin);
  for (const { satir, metas, siralamalar } of yayin) {
    await satirYaz(cikti, satir, metas);
    for (const [sira, liste] of Object.entries(siralamalar ?? {})) await siralamaYaz(cikti, satir, sira, liste);
  }
  for (const { type, ad, metas } of kartYayini) {
    await siralamaYaz(cikti, { type, id: KART_KATALOGU }, ad, metas);
  }
  for (const seri of seriler) {
    await seriYaz(cikti, seri.no, metalar(seri.filmler), { eski: eskiSeriler.has(seri.no) });
  }
  const katalogSatirlari = satirlar.map((s) => ({ ...s, siralamalar: gorunen.get(`${s.type}:${s.id}`) }));
  const kartTurleri = ["movie", "series"].filter((type) => kartYayini.some((k) => k.type === type));
  await yaz("manifest.json", JSON.stringify(
    manifestYap(katalogSatirlari, seriler, seriler.filter((s) => eskiSeriler.has(s.no)), kartTurleri)));
  await yaz("durum/kimlikler.json", JSON.stringify(defter.disaAktar()));
  const koleksiyonlar = koleksiyonlariYap(platformlar, {
    numaralar, seriler: kartlar, siteKoku, siralamalar: gorunen, kartKoleksiyonlari, kartMetalari,
  });
  const koleksiyonJson = koleksiyonMetni(koleksiyonlar);
  await yaz("koleksiyonlar.json", koleksiyonJson);
  await yaz("index.html", sayfaYap({ koleksiyonJson, guncelleme: bugun }));
  await cp(KART_KLASORU, join(cikti, "kart"), { recursive: true });
  if (anahtar) await anahtarTara(cikti, anahtar);

  const toplam = yayin.reduce((n, y) => n + y.metas.length, 0);
  const rapor = [`${bugun}: ${yayin.length} satır, ${toplam} içerik`, `${kartlar.length} seri kartı`, `${kartMetalari.size} kart listesi`, ...notlar].map((s) => `- ${s}`).join("\n");
  // Yayınlanmış numara listeden düşmez: o gece çekilemese de sonra yeniden denenir.
  // durum.seriler (eski seri-<no> katalogları) olduğu gibi kalır, büyümez.
  const yayinlanan = birlesim(sabit, seriler.map((s) => s.no));
  return {
    durum: {
      ...durum, platformKurali: PLATFORM_KURALI, siralama: SIRALAMA_SURUMU, satirlar: kayitlar, seriKartlari: yayinlanan,
      kartlar: kartKayitlari,
    },
    rapor,
  };
}

async function ana() {
  const anahtar = process.env.TMDB_KEY?.trim();
  if (!anahtar) {
    console.error("TMDB_KEY tanımlı değil. Anahtarı TMDB_KEY ortam değişkeni olarak ver.");
    process.exitCode = 1;
    return;
  }
  try {
    const kok = fileURLToPath(new URL("..", import.meta.url));
    const durumYolu = resolve(kok, "durum.json");
    const { durum, rapor } = await uret({
      tmdb: tmdbIstemcisi({ anahtar }),
      getir: fetch,
      cikti: resolve(kok, "site"),
      durum: JSON.parse(await readFile(durumYolu, "utf8")),
      siteKoku: process.env.SITE_KOKU,
      bugun: new Date().toISOString().slice(0, 10),
      anahtar,
      bildir: (satir) => console.log(satir),
    });
    await writeFile(durumYolu, `${JSON.stringify(durum, null, 2)}\n`);
    console.log(rapor);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${rapor}\n`);
  } catch (hata) {
    console.error(`HATA: ${String(hata.message).replaceAll(anahtar, "***")}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await ana();
