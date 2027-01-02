import { KART_KATALOGU, MANIFEST_KIMLIGI, SERI_KATALOGU } from "./yayin.mjs";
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

const slug = (ad) => ad.replaceAll("ı", "i").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// metalar: "type:kart adı" -> gösterilecek liste. Aynı koleksiyonda iki kart aynı arka planı almaz.
function kartKoleksiyonu({ id, title, kartlar }, metalar) {
  const kullanilan = new Set();
  const folders = kartlar.flatMap(({ ad }) => {
    const turler = TURLER.filter((type) => metalar.get(`${type}:${ad}`)?.length);
    if (!turler.length) return [];
    const ogeler = turler.flatMap((type) => metalar.get(`${type}:${ad}`));
    const arka = ogeler.find((m) => m.background && !kullanilan.has(m.background))?.background;
    if (arka) kullanilan.add(arka);
    const kapak = arka?.replace("/t/p/w1280", "/t/p/w780") ?? ogeler[0].poster;
    return [{
      id: `${id}-${slug(ad)}`,
      title: ad,
      ...(kapak && { coverImageUrl: kapak }),
      tileShape: "landscape",
      hideTitle: false,
      sources: turler.map((type) =>
        ({ provider: "addon", addonId: MANIFEST_KIMLIGI, type, catalogId: KART_KATALOGU, genre: ad })),
    }];
  });
  return folders.length ? [koleksiyon(id, title, folders)] : [];
}

// Yapıştırılan metin şişmesin: girinti yok, her koleksiyon ve kart ayrı satırda.
export function koleksiyonMetni(koleksiyonlar) {
  const satirlar = koleksiyonlar.map(({ folders, ...ust }) =>
    `${JSON.stringify(ust).slice(0, -1)},"folders":[\n${folders.map((f) => JSON.stringify(f)).join(",\n")}\n]}`);
  return `[\n${satirlar.join(",\n")}\n]`;
}

export function koleksiyonlariYap(platformlar, {
  numaralar, seriler = [], siteKoku, siralamalar, kartKoleksiyonlari = [], kartMetalari = new Map(),
}) {
  const liste = PLATFORM_KOLEKSIYONLARI.map(({ id, title, yerli }) => koleksiyon(id, title,
    platformlar.filter((p) => p.yerli === yerli)
      .map((p) => platformKarti(id, p, numaralar, siteKoku, siralamalar))));
  const kartli = (vitrin) => kartKoleksiyonlari.filter((k) => (k.id === "vitrin") === vitrin)
    .flatMap((k) => kartKoleksiyonu(k, kartMetalari));
  const hepsi = [...kartli(true), ...liste, ...kartli(false)];
  if (seriler.length) hepsi.push(koleksiyon("film-serileri", "Film Serileri", seriler.map(seriKarti)));
  return hepsi;
}
