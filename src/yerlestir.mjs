// Her içeriği tek platforma yerleştirir. Öncelik sırası:
// 1. platformun kendi yapımı, 2. Türkiye'de bulunduğu platform, 3. en çok ülkede sunan platform, 4. platform sırası.

const BOS = { kendi: false, tr: false, studyo: false, ulke: 0 };

const oncelik = (a, b) => b.kendi - a.kendi || b.tr - a.tr || b.studyo - a.studyo || b.ulke - a.ulke;

// listeler: [{ type, ogeler, kapsam, ulkeSayisi }], kapsam: tmdbNo -> { kendi, tr, studyo, ulke }.
// Aynı sırayla yeni öğe listeleri döner; hiçbir içerik bütün listelerden birden çıkmaz.
export function tekPlatformaYerlestir(listeler) {
  const yerler = new Map(); // "type:tmdbNo" -> { sira, bilgi }
  listeler.forEach(({ type, ogeler, kapsam }, sira) => {
    for (const { tmdb } of ogeler) {
      const anahtar = `${type}:${tmdb}`;
      const bilgi = kapsam.get(tmdb) ?? BOS;
      const simdiki = yerler.get(anahtar);
      if (!simdiki || oncelik(bilgi, simdiki.bilgi) < 0) yerler.set(anahtar, { sira, bilgi });
    }
  });
  return listeler.map(({ type, ogeler, kapsam, ulkeSayisi }, sira) => {
    // Az ülkede olan geriye düşer; kendi yapımı ve Türkiye'de olan tam popülerliğiyle sıralanır.
    const puan = ({ tmdb, pop }) => {
      const { kendi, tr, ulke } = kapsam.get(tmdb) ?? BOS;
      return kendi || tr ? pop : pop * (ulke / Math.max(ulkeSayisi, 1));
    };
    return ogeler
      .filter(({ tmdb }) => yerler.get(`${type}:${tmdb}`).sira === sira)
      .sort((a, b) => puan(b) - puan(a) || b.pop - a.pop || a.tmdb - b.tmdb);
  });
}
