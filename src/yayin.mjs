import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const MANIFEST_KIMLIGI = "nuvio.katalog.tr";
export const SERI_TURU = "Filmler";
// Bütün serilerin tek kataloğu; tür değeri seri numarasıdır.
export const SERI_KATALOGU = "seri";
// Ana sayfa kartlarının kataloğu; tür değeri kart adıdır.
export const KART_KATALOGU = "kart";
const KART_ADLARI = { movie: "Filmler", series: "Diziler" };
const SAYFA_BOYU = 100;

export function metaYap(oge, id) {
  const meta = { id, type: oge.type, name: oge.ad, poster: oge.afis };
  if (oge.arka) meta.background = oge.arka;
  if (oge.konu) meta.description = oge.konu;
  if (oge.yil) meta.releaseInfo = String(oge.yil);
  if (oge.turler?.length) meta.genres = oge.turler;
  // TMDB puanı; Nuvio IMDb etiketiyle gösterebilir. Az oylu puan yazılmaz.
  if (oge.oy >= 10 && oge.puan > 0) meta.imdbRating = oge.puan.toFixed(1);
  return meta;
}

// Zorunlu tür ve showInHome: seri ve kart katalogları ana sayfada satır olmaz.
// Zorunlu arama: Nuvio yoksa her seriyi Keşfet listesine de ekler. Kart yalnız türle açılır.
const gizliKatalog = (id, name, type = "movie") => ({
  type, id, name, showInHome: false,
  extra: [{ name: "search", isRequired: true }, { name: "genre", isRequired: true }],
});

// eskiler: daha önce yapıştırılmış kartların kendi katalogları.
export function manifestYap(satirlar, seriler = [], eskiler = [], kartTurleri = []) {
  return {
    id: MANIFEST_KIMLIGI,
    version: "1.0.0",
    name: "Film ve Dizi Kataloğu",
    description:
      "Her gece yenilenen film ve dizi satırları. This product uses the TMDB API but is not endorsed or certified by TMDB. Platform verisi: JustWatch",
    resources: ["catalog"],
    types: ["movie", "series"],
    idPrefixes: ["tt", "tmdb:"],
    catalogs: [
      ...satirlar.map((s) => ({
        type: s.type, id: s.id, name: s.ad,
        extra: [{ name: "skip" }, ...(s.siralamalar?.length ? [{ name: "genre", options: s.siralamalar }] : [])],
      })),
      ...kartTurleri.map((type) => gizliKatalog(KART_KATALOGU, KART_ADLARI[type], type)),
      ...(seriler.length ? [gizliKatalog(SERI_KATALOGU, "Film Serileri")] : []),
      ...eskiler.map((s) => gizliKatalog(`seri-${s.no}`, s.ad)),
    ],
  };
}

const sayfaYaz = (yol, metas) => writeFile(yol, JSON.stringify({ metas }));

// Ana dosya, sonraki sayfalar ve sonda boş bir sayfa: Nuvio son istekte 404 almasın.
async function sayfalariYaz(metas, anaYol, ekYolu) {
  await sayfaYaz(anaYol, metas.slice(0, SAYFA_BOYU));
  if (!metas.length) return;

  for (let i = SAYFA_BOYU; i < metas.length; i += SAYFA_BOYU) {
    await sayfaYaz(ekYolu(i), metas.slice(i, i + SAYFA_BOYU));
  }
  await sayfaYaz(ekYolu(metas.length), []);
}

export async function satirYaz(kok, satir, metas) {
  const klasor = join(kok, "catalog", satir.type);
  const ekler = join(klasor, satir.id);
  await rm(ekler, { recursive: true, force: true });
  await mkdir(klasor, { recursive: true });

  if (metas.length) await mkdir(ekler);
  await sayfalariYaz(metas, join(klasor, `${satir.id}.json`), (i) => join(ekler, `skip=${i}.json`));
}

// Sıralama sekmesi Nuvio'da tür adresidir. satirYaz'dan sonra çağrılır: o, klasörü siler.
export async function siralamaYaz(kok, satir, ad, metas) {
  const klasor = join(kok, "catalog", satir.type, satir.id);
  await mkdir(klasor, { recursive: true });
  await sayfalariYaz(metas, join(klasor, `genre=${ad}.json`), (i) => join(klasor, `genre=${ad}&skip=${i}.json`));
}

// Seri tek sayfadır; Nuvio tür adresini ister. eski: seri-<no> kataloğunun dosyaları da yazılır.
export async function seriYaz(kok, no, metas, { eski = false } = {}) {
  const klasor = join(kok, "catalog", "movie");
  await mkdir(join(klasor, SERI_KATALOGU), { recursive: true });
  const metin = JSON.stringify({ metas });
  await writeFile(join(klasor, SERI_KATALOGU, `genre=${no}.json`), metin);
  if (!eski) return;
  await mkdir(join(klasor, `seri-${no}`), { recursive: true });
  await writeFile(join(klasor, `seri-${no}.json`), metin);
  await writeFile(join(klasor, `seri-${no}`, `genre=${SERI_TURU}.json`), metin);
}
