// Film serileri: toplanan filmlerin ve aday listesinin serilerinden ölçütü geçenler, en iyiden kötüye;
// filmleri çıkış sırasıyla.
import { seriEkleri } from "../ayar/seriler.mjs";
import { ingilizceGerekli, ogeyeCevir } from "./cek.mjs";

const AFIS = "https://image.tmdb.org/t/p/w500";
const AYNI_ANDA = 10;
const EN_AZ_FILM = 2;
const EN_AZ_OY = 1000;
const EN_AZ_YERLI_OY = 10;
// Sıralama: film başına oyu az olan serinin puanı ortalamaya çekilir.
const AGIRLIK_OYU = 1500;
const ORTALAMA_PUAN = 6.5;

const SERI_EKI = /(\s*(\[(seri|koleks[iİ]yon)\]|\(ser[iİ]\))|\s+(koleks[iİ]yonu?|(f[iİ]lm\s+)?ser[iİ]s[iİ]|collect[iİ]on|kollekt[iİ]on|f[iİ]lmre[iİ]he|f[iİ]lm\s+ser[iİ]es|saga|ser[iİ]))\s*$/i;
const ANIMASYON_SERI = /\[an[iİ]masyon[\s-]*ser[iİ]\]/i;

// TMDB'de Türkçe adı bozuk ya da eksik olanlar.
const AD_DUZELT = new Map([
  [89137, "Ejderhanı Nasıl Eğitirsin"],
  [102128, "Yalnız Kurt ve Yavrusu"],
  [123800, "Gün Doğmadan Üçlemesi"],
  [126209, "Halloween (Rob Zombie)"],
  [153010, "Güzel ve Çirkin"],
  [222639, "Dedektif Dee"],
  [690423, "İntihar Odası"],
  [829561, "365 Gün"],
  [1196130, "Beton Ütopya"],
  [1731459, "Güllü"],
  [1889687, "Dolar Üçlemesi"],
]);

function adTemizle(ham) {
  let ad = ham.replace(ANIMASYON_SERI, "(Animasyon)");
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
  const yerli = parcalar.filter((p) => p.original_language === "tr").length * 2 > parcalar.length;
  const gecti = parcalar.length >= EN_AZ_FILM && oy >= (yerli ? EN_AZ_YERLI_OY : EN_AZ_OY);
  const ortOy = oy / parcalar.length;
  const puan = oy ? puanToplami / oy : 0;
  const agirlikli = (ortOy * puan + AGIRLIK_OYU * ORTALAMA_PUAN) / (ortOy + AGIRLIK_OYU);
  return { no, ad: seri.name, afis: AFIS + (seri.poster_path || parcalar[0].poster_path), parcalar, oy, agirlikli, gecti };
}

// Aynı ada düşen kartlar ilk filmin yılıyla ayrılır.
function ayniAdlariAyir(kartlar) {
  const anahtar = (s) => s.ad.toLocaleLowerCase("tr");
  const sayi = new Map();
  for (const s of kartlar) sayi.set(anahtar(s), (sayi.get(anahtar(s)) ?? 0) + 1);
  for (const s of kartlar.filter((k) => sayi.get(anahtar(k)) > 1)) s.ad = `${s.ad} (${s.filmler[0].yil})`;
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
// liste: filmlerden bağımsız ek aday seri numaraları.
// sabit: daha önce yayınlanmış seriler; ölçütü geçmese de döner, yapıştırılmış kartlar boş kalmasın.
export async function serileriCek({
  tmdb, defter, filmler, turAdlari, bugun, liste = [], sabit = [], enCokAday = 1500,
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
  const ekAdaylar = liste.map((no) => anaSeri.get(no) ?? no);
  const nolar = [...new Set([...adaylar, ...ekAdaylar, ...sabit, ...parcalar.map((no) => anaSeri.get(no))])]
    .filter((no) => !anaSeri.has(no));

  const alinan = [];
  for (let sira = 0; sira < nolar.length; sira += AYNI_ANDA) {
    const seriler = await Promise.all(nolar.slice(sira, sira + AYNI_ANDA).map((no) => seriyiAl(tmdb, no, bugun, ekler.get(no))));
    alinan.push(...seriler.filter(Boolean));
  }
  alinan.sort((a, b) => b.agirlikli - a.agirlikli || b.oy - a.oy || a.no - b.no);
  const secilen = new Set(alinan.filter((s) => s.gecti));
  const yayinda = new Set([...sabit, ...parcalar.map((no) => anaSeri.get(no))]);
  const kalan = alinan.filter((s) => secilen.has(s) || yayinda.has(s.no));

  const sonuc = [];
  for (let sira = 0; sira < kalan.length; sira += AYNI_ANDA) {
    sonuc.push(...await Promise.all(kalan.slice(sira, sira + AYNI_ANDA)
      .map((s) => seriyiCevir(tmdb, { ...s, secili: secilen.has(s) }, turAdlari, ekler.get(s.no)))));
  }
  ayniAdlariAyir(sonuc.filter((s) => s.secili && s.filmler.length));
  const bulunan = new Map(sonuc.map((s) => [s.no, s]));
  for (const no of parcalar) {
    const ana = bulunan.get(anaSeri.get(no));
    if (ana) sonuc.push({ ...ana, no, secili: false });
  }
  return sonuc.filter((s) => s.filmler.length);
}
