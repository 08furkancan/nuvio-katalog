// Platform kartlarının ek sıralama sekmeleri: popüler sıradaki listeden altı ayrı liste kurar.
export const SIRALAMALAR = ["Trend", "Yeni", "En iyi", "Yerli", "Yerli yeni", "Yabancı"];

const EN_COK = 500;
// Yeni yalnız en popülerlerden seçilir: kimsenin bilmediği kayıtlar en üste yığılmasın.
const HAVUZ = 2000;
// Az oylu içerik ortalamaya çekilir: birkaç tam puan listenin başına geçmesin.
const EN_AZ_OY = 10;
const AGIRLIK_OYU = 300;
const ORTALAMA_PUAN = 6.5;
const EN_AZ_ICERIK = 10;
const YERLI_SEKMELERI = ["Yerli", "Yerli yeni", "Yabancı"];

const agirlikli = (o) => (o.oy * o.puan + AGIRLIK_OYU * ORTALAMA_PUAN) / (o.oy + AGIRLIK_OYU);

// Sıralama kararlıdır: eşitlikte girdi sırası kalır.
const yeniler = (ogeler, bugun) => ogeler
  .filter((o) => o.tarih && o.tarih <= bugun)
  .slice(0, HAVUZ)
  .sort((a, b) => b.tarih.localeCompare(a.tarih));

export function siralamalariYap(ogeler, { trend, bugun }) {
  const yerliler = ogeler.filter((o) => o.yerli);
  const listeler = {
    "Trend": ogeler.filter((o) => trend.has(o.tmdb)).sort((a, b) => trend.get(a.tmdb) - trend.get(b.tmdb)),
    "Yeni": yeniler(ogeler, bugun),
    "En iyi": ogeler.filter((o) => o.oy >= EN_AZ_OY).sort((a, b) => agirlikli(b) - agirlikli(a)),
    "Yerli": yerliler,
    "Yerli yeni": yeniler(yerliler, bugun),
    "Yabancı": ogeler.filter((o) => !o.yerli),
  };
  return Object.fromEntries(SIRALAMALAR.map((ad) => [ad, listeler[ad].slice(0, EN_COK)]));
}

// Gösterilecek sekmeler. Yerli ayrımı iki taraf da doluysa anlamlıdır: yoksa Popüler'in kopyası olur.
export function sekmeler(listeler) {
  const yeterli = (ad) => listeler[ad].length >= EN_AZ_ICERIK;
  const ayrim = yeterli("Yerli") && yeterli("Yabancı");
  return SIRALAMALAR.filter((ad) => yeterli(ad) && (ayrim || !YERLI_SEKMELERI.includes(ad)));
}
