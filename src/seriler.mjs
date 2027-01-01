// Film serileri: toplanan filmlerin serilerinden ölçütü geçenler, toplam oya göre; filmleri çıkış sırasıyla.
import { seriEkleri } from "../ayar/seriler.mjs";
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

// Seriyi, ayarda ona eklenen seri ve filmlerle birlikte verir; her film bir kez.
async function hamSeri(tmdb, no, language, ek) {
  const [seri, ...ekSeriler] = await Promise.all(
    [no, ...(ek?.seriler ?? [])].map((n) => tmdb.al(`/collection/${n}`, { language })));
  if (!seri) return null;
  const filmler = await Promise.all((ek?.filmler ?? []).map((n) => tmdb.al(`/movie/${n}`, { language })));
  const hepsi = [
    ...[seri, ...ekSeriler].flatMap((s) => s?.parts ?? []),
    ...filmler.filter(Boolean).map((f) => ({ ...f, genre_ids: (f.genres ?? []).map((t) => t.id) })),
  ];
  return { ...seri, parts: [...new Map(hepsi.map((p) => [p.id, p])).values()] };
}

async function seriyiAl(tmdb, no, bugun, ek) {
  const seri = await hamSeri(tmdb, no, "tr-TR", ek);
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
async function seriyiCevir(tmdb, { no, ad, afis, parcalar, secili }, turAdlari, ek) {
  const adGerekli = latinDegil(ad);
  const ingilizce = adGerekli || parcalar.some((p) => ingilizceGerekli(p, "movie"))
    ? await hamSeri(tmdb, no, "en-US", ek)
    : null;
  const en = new Map((ingilizce?.parts ?? []).map((p) => [p.id, p]));
  const filmler = parcalar.flatMap((p) => ogeyeCevir(p, en.get(p.id), "movie", turAdlari) ?? []);
  return { no, ad: ek?.ad ?? AD_DUZELT.get(no) ?? adTemizle((adGerekli && ingilizce?.name) || ad), afis, filmler, secili };
}

// ekler: ana seriye katılan parçalar. Parçanın kendi kartı seçilmez; daha önce yayınlandıysa bütün seriyi gösterir.
// sabit: daha önce yayınlanmış seriler; ölçütü geçmese de döner, yapıştırılmış kartlar boş kalmasın.
export async function serileriCek({
  tmdb, defter, filmler, turAdlari, bugun, sabit = [], enCokAday = 1500, enCokSeri = 30,
  ekler = seriEkleri,
}) {
  const anaSeri = new Map([...ekler].flatMap(([ana, ek]) => (ek.seriler ?? []).map((no) => [no, ana])));
  const populerlik = new Map();
  for (const film of filmler) {
    const ham = defter.seri(film.tmdb);
    const no = anaSeri.get(ham) ?? ham;
    if (no !== null) populerlik.set(no, Math.max(film.pop, populerlik.get(no) ?? 0));
  }
  const adaylar = [...populerlik].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, enCokAday).map(([no]) => no);
  const parcalar = sabit.filter((no) => anaSeri.has(no));
  const nolar = [...new Set([...adaylar, ...sabit, ...parcalar.map((no) => anaSeri.get(no))])]
    .filter((no) => !anaSeri.has(no));

  const alinan = [];
  for (let sira = 0; sira < nolar.length; sira += AYNI_ANDA) {
    const seriler = await Promise.all(nolar.slice(sira, sira + AYNI_ANDA).map((no) => seriyiAl(tmdb, no, bugun, ekler.get(no))));
    alinan.push(...seriler.filter(Boolean));
  }
  alinan.sort((a, b) => b.oy - a.oy || a.no - b.no);
  const secilen = new Set(alinan.filter((s) => s.gecti).slice(0, enCokSeri));
  const yayinda = new Set([...sabit, ...parcalar.map((no) => anaSeri.get(no))]);
  const kalan = alinan.filter((s) => secilen.has(s) || yayinda.has(s.no));

  const sonuc = [];
  for (let sira = 0; sira < kalan.length; sira += AYNI_ANDA) {
    sonuc.push(...await Promise.all(kalan.slice(sira, sira + AYNI_ANDA)
      .map((s) => seriyiCevir(tmdb, { ...s, secili: secilen.has(s) }, turAdlari, ekler.get(s.no)))));
  }
  const bulunan = new Map(sonuc.map((s) => [s.no, s]));
  for (const no of parcalar) {
    const ana = bulunan.get(anaSeri.get(no));
    if (ana) sonuc.push({ ...ana, no, secili: false });
  }
  return sonuc.filter((s) => s.filmler.length);
}
