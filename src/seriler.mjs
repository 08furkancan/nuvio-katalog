// "Seri Filmler" satırı: toplanan filmlerin serileri, seri içinde çıkış sırasıyla.
import { ingilizceGerekli, ogeyeCevir } from "./cek.mjs";

const AYNI_ANDA = 10;

async function seriyiAl(tmdb, no, turAdlari, bugun) {
  const yol = `/collection/${no}`;
  const seri = await tmdb.al(yol, { language: "tr-TR" });
  const cikmis = (seri?.parts ?? [])
    .filter((p) => !p.adult && p.poster_path && p.release_date && p.release_date <= bugun)
    .sort((a, b) => a.release_date.localeCompare(b.release_date) || a.id - b.id);
  if (cikmis.length < 2) return [];
  let en = new Map();
  if (cikmis.some((p) => ingilizceGerekli(p, "movie"))) {
    const ingilizce = await tmdb.al(yol, { language: "en-US" });
    en = new Map((ingilizce?.parts ?? []).map((p) => [p.id, p]));
  }
  const ogeler = cikmis.flatMap((p) => ogeyeCevir(p, en.get(p.id), "movie", turAdlari) ?? []);
  return ogeler.length < 2 ? [] : ogeler;
}

export async function serileriCek({ tmdb, defter, filmler, turAdlari, bugun, enCokSeri = 500 }) {
  const populerlik = new Map();
  for (const film of filmler) {
    const no = defter.seri(film.tmdb);
    if (no !== null) populerlik.set(no, Math.max(film.pop, populerlik.get(no) ?? 0));
  }
  const adaylar = [...populerlik].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([no]) => no);

  const secilen = [];
  for (let sira = 0; sira < adaylar.length && secilen.length < enCokSeri;) {
    const dilim = adaylar.slice(sira, sira + Math.min(AYNI_ANDA, enCokSeri - secilen.length));
    sira += dilim.length;
    const seriler = await Promise.all(dilim.map((no) => seriyiAl(tmdb, no, turAdlari, bugun)));
    secilen.push(...seriler.filter((s) => s.length));
  }
  return secilen.flat();
}
