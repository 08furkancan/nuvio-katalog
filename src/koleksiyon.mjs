import { MANIFEST_KIMLIGI } from "./yayin.mjs";

const KOLEKSIYONLAR = [
  { id: "yabanci-film", title: "Yabancı Platformlar Film", yerli: false, type: "movie" },
  { id: "yabanci-dizi", title: "Yabancı Platformlar Dizi", yerli: false, type: "series" },
  { id: "yerli-film", title: "Yerli Platformlar Film", yerli: true, type: "movie" },
  { id: "yerli-dizi", title: "Yerli Platformlar Dizi", yerli: true, type: "series" },
];

export function koleksiyonlariYap(platformlar, numaralar) {
  return KOLEKSIYONLAR.map(({ id, title, yerli, type }) => ({
    id,
    title,
    pinToTop: true,
    viewMode: "TABBED_GRID",
    showAllTab: false,
    folders: platformlar
      .filter((p) => p.yerli === yerli)
      .map((p) => {
        const logo = numaralar.logo?.[p.id];
        return {
          id: `${id}-${p.id}`,
          title: p.ad,
          ...(logo && { coverImageUrl: `https://image.tmdb.org/t/p/w500${logo}` }),
          tileShape: "square",
          hideTitle: false,
          sources: [{ provider: "addon", addonId: MANIFEST_KIMLIGI, type, catalogId: p.id }],
        };
      }),
  }));
}
