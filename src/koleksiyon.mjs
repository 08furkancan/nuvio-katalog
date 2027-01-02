import { MANIFEST_KIMLIGI, SERI_KATALOGU } from "./yayin.mjs";
import { SIRALAMALAR } from "./siralama.mjs";

const PLATFORM_KOLEKSIYONLARI = [
  { id: "populer-platformlar", title: "Popüler Platformlar", yerli: false },
  { id: "yerli-platformlar", title: "Yerli Platformlar", yerli: true },
];

const koleksiyon = (id, title, folders) =>
  ({ id, title, pinToTop: true, viewMode: "TABBED_GRID", showAllTab: false, folders });

const TURLER = ["movie", "series"];

// Önce ana satırın (türsüz) kaynakları, sonra her sıralamanın film ve dizi kaynağı.
function platformKaynaklari(id, siralamalar) {
  const kaynak = (type, genre) =>
    ({ provider: "addon", addonId: MANIFEST_KIMLIGI, type, catalogId: id, ...(genre && { genre }) });
  const sirali = SIRALAMALAR.flatMap((ad) => TURLER
    .filter((type) => siralamalar?.get(`${type}:${id}`)?.includes(ad))
    .map((type) => kaynak(type, ad)));
  return [...TURLER.map((type) => kaynak(type)), ...sirali];
}

function platformKarti(koleksiyonId, p, numaralar, siteKoku, siralamalar) {
  const logo = numaralar.logo?.[p.id];
  const kapak = siteKoku
    ? `${siteKoku.replace(/\/+$/, "")}/kart/${p.id}.jpg`
    : logo && `https://image.tmdb.org/t/p/w500${logo}`;
  return {
    id: `${koleksiyonId}-${p.id}`,
    title: p.ad,
    ...(kapak && { coverImageUrl: kapak }),
    tileShape: "landscape",
    hideTitle: false,
    sources: platformKaynaklari(p.id, siralamalar),
  };
}

const seriKarti = ({ no, ad, afis }) => ({
  id: `seri-${no}`,
  title: ad,
  coverImageUrl: afis.replace("/t/p/w500", "/t/p/w342"),
  tileShape: "poster",
  sources: [{ provider: "addon", addonId: MANIFEST_KIMLIGI, type: "movie", catalogId: SERI_KATALOGU, genre: String(no) }],
});

// Yapıştırılan metin şişmesin: girinti yok, her koleksiyon ve kart ayrı satırda.
export function koleksiyonMetni(koleksiyonlar) {
  const satirlar = koleksiyonlar.map(({ folders, ...ust }) =>
    `${JSON.stringify(ust).slice(0, -1)},"folders":[\n${folders.map((f) => JSON.stringify(f)).join(",\n")}\n]}`);
  return `[\n${satirlar.join(",\n")}\n]`;
}

export function koleksiyonlariYap(platformlar, { numaralar, seriler = [], siteKoku, siralamalar }) {
  const liste = PLATFORM_KOLEKSIYONLARI.map(({ id, title, yerli }) => koleksiyon(id, title,
    platformlar.filter((p) => p.yerli === yerli)
      .map((p) => platformKarti(id, p, numaralar, siteKoku, siralamalar))));
  if (seriler.length) liste.push(koleksiyon("film-serileri", "Film Serileri", seriler.map(seriKarti)));
  return liste;
}
