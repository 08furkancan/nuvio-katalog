// Platform kartlarının ek sıralama sekmeleri: popüler sıradaki listeden yedi ayrı liste kurar.
export const SIRALAMALAR = ["Popüler", "Trend", "Yeni", "En iyi", "Yerli", "Yerli yeni", "Yabancı"];

const EN_COK = 500;
// Yeni yalnız en popülerlerden seçilir: kimsenin bilmediği kayıtlar en üste yığılmasın.
const HAVUZ = 2000;
// Az oylu içerik ortalamaya çekilir: birkaç tam puan listenin başına geçmesin.
const EN_AZ_OY = 10;
const AGIRLIK_OYU = 300;
const ORTALAMA_PUAN = 6.5;
const EN_AZ_ICERIK = 10;
const YERLI_SEKMELERI = ["Yerli", "Yerli yeni", "Yabancı"];

export const agirlikli = (o) => (o.oy * o.puan + AGIRLIK_OYU * ORTALAMA_PUAN) / (o.oy + AGIRLIK_OYU);

// Sıralama kararlıdır: eşitlikte girdi sırası kalır.
const yeniler = (ogeler, bugun) => ogeler
  .filter((o) => o.tarih && o.tarih <= bugun)
  .slice(0, HAVUZ)
  .sort((a, b) => b.tarih.localeCompare(a.tarih));

const trendler = (ogeler, trend) => ogeler
  .filter((o) => trend.has(o.tmdb))
  .sort((a, b) => trend.get(a.tmdb) - trend.get(b.tmdb));

// Ana satır: elle öne alınanlar, haftanın trendleri, sonra popüler sırada kalanlar. Hiçbir içerik düşmez.
export function trendleBaslat(ogeler, trend, one = []) {
  const oneAlinan = new Set(one.flatMap((no) => ogeler.find((o) => o.tmdb === no) ?? []));
  const kalan = ogeler.filter((o) => !oneAlinan.has(o));
  return [...oneAlinan, ...trendler(kalan, trend), ...kalan.filter((o) => !trend.has(o.tmdb))];
}

export function siralamalariYap(ogeler, { trend, bugun }) {
  const yerliler = ogeler.filter((o) => o.yerli);
  const listeler = {
    "Popüler": ogeler,
    "Trend": trendler(ogeler, trend),
    "Yeni": yeniler(ogeler, bugun),
    "En iyi": ogeler.filter((o) => o.oy >= EN_AZ_OY).sort((a, b) => agirlikli(b) - agirlikli(a)),
    "Yerli": yerliler,
    "Yerli yeni": yeniler(yerliler, bugun),
    "Yabancı": ogeler.filter((o) => !o.yerli),
  };
  return Object.fromEntries(SIRALAMALAR.map((ad) => [ad, listeler[ad].slice(0, EN_COK)]));
}

// Gösterilecek sekmeler. Kopya sekme gösterilmez: trendi olmayan platformda ana satır zaten popüler sıradadır,
// tek taraflı platformda da yerli ayrımı bir şey değiştirmez.
export function sekmeler(listeler) {
  const yeterli = (ad) => listeler[ad].length >= EN_AZ_ICERIK;
  const ayrim = yeterli("Yerli") && yeterli("Yabancı");
  return SIRALAMALAR.filter((ad) => yeterli(ad)
    && (ad !== "Popüler" || listeler.Trend.length > 0)
    && (ayrim || !YERLI_SEKMELERI.includes(ad)));
}
