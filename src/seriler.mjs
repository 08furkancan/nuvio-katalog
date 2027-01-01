// Film serileri: toplanan filmlerin serilerinden ölçütü geçenler, toplam oya göre; filmleri çıkış sırasıyla.
import { ingilizceGerekli, ogeyeCevir } from "./cek.mjs";

const AFIS = "https://image.tmdb.org/t/p/w500";
const AYNI_ANDA = 10;
const EN_AZ_FILM = 3;
const EN_AZ_OY = 10000;
const EN_AZ_PUAN = 6.5;

const SERI_EKI = /(\s*(\[(seri|koleks[iİ]yon)\]|\(ser[iİ]\))|\s+(koleks[iİ]yonu?|ser[iİ]s[iİ]|collect[iİ]on))\s*$/i;

// TMDB'de Türkçe adı bozuk ya da eksik olanlar.
const AD_DUZELT = new Map([
  [89137, "Ejderhanı Nasıl Eğitirsin"],
  [123800, "Gün Doğmadan Üçlemesi"],
  [153010, "Güzel ve Çirkin"],
  [829561, "365 Gün"],
  [1889687, "Dolar Üçlemesi"],
]);

function adTemizle(ham) {
  let ad = ham;
  while (SERI_EKI.test(ad)) ad = ad.replace(SERI_EKI, "").replace(/[\s\-–:]+$/, "");
  return ad || ham;
}

// "ドラゴンボールZ" gibi tek tük Latin harfli adlar da Latin sayılmaz.
const latinDegil = (ad) =>
  (ad.match(/\p{Script=Latin}/gu)?.length ?? 0) * 2 < (ad.match(/\p{L}/gu)?.length ?? 0);

async function seriyiAl(tmdb, no, bugun) {
  const seri = await tmdb.al(`/collection/${no}`, { language: "tr-TR" });
  const parcalar = (seri?.parts ?? [])
    .filter((p) => !p.adult && p.poster_path && p.release_date && p.release_date <= bugun)
    .sort((a, b) => a.release_date.localeCompare(b.release_date) || a.id - b.id);
  if (!parcalar.length) return null;
  const oy = parcalar.reduce((n, p) => n + (p.vote_count ?? 0), 0);
  const puanToplami = parcalar.reduce((n, p) => n + (p.vote_average ?? 0) * (p.vote_count ?? 0), 0);
  // Pay, tam sınırdaki ortalamanın kayan nokta hatasıyla elenmemesi için.
  const gecti = parcalar.length >= EN_AZ_FILM && oy >= EN_AZ_OY && puanToplami / oy >= EN_AZ_PUAN - 1e-9;
  return { no, ad: seri.name, afis: AFIS + (seri.poster_path || parcalar[0].poster_path), parcalar, oy, gecti };
}

// İngilizce yanıt hem film hem seri adı yedeği için bir kez istenir.
async function seriyiCevir(tmdb, { no, ad, afis, parcalar, secili }, turAdlari) {
  const adGerekli = latinDegil(ad);
  const ingilizce = adGerekli || parcalar.some((p) => ingilizceGerekli(p, "movie"))
    ? await tmdb.al(`/collection/${no}`, { language: "en-US" })
    : null;
  const en = new Map((ingilizce?.parts ?? []).map((p) => [p.id, p]));
  const filmler = parcalar.flatMap((p) => ogeyeCevir(p, en.get(p.id), "movie", turAdlari) ?? []);
  return { no, ad: AD_DUZELT.get(no) ?? adTemizle((adGerekli && ingilizce?.name) || ad), afis, filmler, secili };
}

// sabit: daha önce yayınlanmış seriler; ölçütü geçmese de döner, yapıştırılmış kartlar boş kalmasın.
export async function serileriCek({
  tmdb, defter, filmler, turAdlari, bugun, sabit = [], enCokAday = 1500, enCokSeri = 30,
}) {
  const populerlik = new Map();
  for (const film of filmler) {
    const no = defter.seri(film.tmdb);
    if (no !== null) populerlik.set(no, Math.max(film.pop, populerlik.get(no) ?? 0));
  }
  const adaylar = [...populerlik].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, enCokAday).map(([no]) => no);
  const nolar = [...new Set([...adaylar, ...sabit])];

  const alinan = [];
  for (let sira = 0; sira < nolar.length; sira += AYNI_ANDA) {
    const seriler = await Promise.all(nolar.slice(sira, sira + AYNI_ANDA).map((no) => seriyiAl(tmdb, no, bugun)));
    alinan.push(...seriler.filter(Boolean));
  }
  alinan.sort((a, b) => b.oy - a.oy || a.no - b.no);
  const secilen = new Set(alinan.filter((s) => s.gecti).slice(0, enCokSeri));
  const yayinda = new Set(sabit);
  const kalan = alinan.filter((s) => secilen.has(s) || yayinda.has(s.no));

  const sonuc = [];
  for (let sira = 0; sira < kalan.length; sira += AYNI_ANDA) {
    sonuc.push(...await Promise.all(kalan.slice(sira, sira + AYNI_ANDA)
      .map((s) => seriyiCevir(tmdb, { ...s, secili: secilen.has(s) }, turAdlari))));
  }
  return sonuc.filter((s) => s.filmler.length);
}
