import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const MANIFEST_KIMLIGI = "nuvio.katalog.tr";
const SAYFA_BOYU = 100;

export function metaYap(oge, id) {
  const meta = { id, type: oge.type, name: oge.ad, poster: oge.afis };
  if (oge.arka) meta.background = oge.arka;
  if (oge.konu) meta.description = oge.konu;
  if (oge.yil) meta.releaseInfo = String(oge.yil);
  if (oge.turler?.length) meta.genres = oge.turler;
  return meta;
}

export function manifestYap(satirlar) {
  return {
    id: MANIFEST_KIMLIGI,
    version: "1.0.0",
    name: "Film ve Dizi Kataloğu",
    description:
      "Her gece yenilenen film ve dizi satırları. This product uses the TMDB API but is not endorsed or certified by TMDB. Platform verisi: JustWatch",
    resources: ["catalog"],
    types: ["movie", "series"],
    idPrefixes: ["tt", "tmdb:"],
    catalogs: satirlar.map((s) => ({ type: s.type, id: s.id, name: s.ad, extra: [{ name: "skip" }] })),
  };
}

// Ana dosya, sonraki sayfalar ve sonda boş bir sayfa: Nuvio son istekte 404 almasın.
export async function satirYaz(kok, satir, metas) {
  const klasor = join(kok, "catalog", satir.type);
  const ekler = join(klasor, satir.id);
  await rm(ekler, { recursive: true, force: true });
  await mkdir(klasor, { recursive: true });

  const yaz = (yol, dilim) => writeFile(yol, JSON.stringify({ metas: dilim }));
  await yaz(join(klasor, `${satir.id}.json`), metas.slice(0, SAYFA_BOYU));
  if (!metas.length) return;

  await mkdir(ekler);
  for (let i = SAYFA_BOYU; i < metas.length; i += SAYFA_BOYU) {
    await yaz(join(ekler, `skip=${i}.json`), metas.slice(i, i + SAYFA_BOYU));
  }
  await yaz(join(ekler, `skip=${metas.length}.json`), []);
}
