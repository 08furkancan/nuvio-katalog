// Ayarlardan sıralı satır listesini ve TMDB discover sorgularını kurar.
const TIPLER = [
  { type: "movie", alan: "film", tarih: "primary_release_date.lte", yapimci: "with_companies", numara: "sirket" },
  { type: "series", alan: "dizi", tarih: "first_air_date.lte", yapimci: "with_networks", numara: "ag" },
];

function platformSatiri(platform, tip, numaralar) {
  const saglayici = (bolgeler = []) => bolgeler.flatMap((bolge) => {
    const numara = numaralar.saglayici[platform.id]?.[bolge];
    return numara === undefined ? [] : [{
      watch_region: bolge,
      with_watch_providers: String(numara),
      with_watch_monetization_types: "flatrate|free|ads",
      include_adult: "false",
    }];
  });
  const sorgular = saglayici(platform.bolgeler);
  const kendi = platform.kendiYapim ? numaralar[tip.numara][platform.id] : undefined;
  if (kendi?.length) sorgular.push({ [tip.yapimci]: kendi.join("|"), include_adult: "false" });
  return {
    id: platform.id, ad: platform.ad, type: tip.type, grup: "platform", yerli: platform.yerli,
    enCok: null, sorgular, yedekSorgular: saglayici(platform.yedekBolgeler),
  };
}

function turSatiri(tur, tip, numaralar, bugun) {
  const tanim = tur[tip.alan];
  const cevir = (adlar) => adlar.map((ad) => {
    if (!Object.hasOwn(numaralar.kelime, ad)) {
      throw new Error(`numaralar.json içinde kelime yok: "${ad}" (${tur.id})`);
    }
    return numaralar.kelime[ad];
  }).join("|");

  const sorgu = {};
  if (tanim.tur) sorgu.with_genres = tanim.tur;
  if (tanim.kelimeler) sorgu.with_keywords = cevir(tanim.kelimeler);
  if (tanim.haric) sorgu.without_keywords = cevir(tanim.haric);
  if (tanim.ulke) sorgu.with_origin_country = tanim.ulke;
  const yerli = tur.id === "tur-yerli";
  sorgu["vote_count.gte"] = yerli ? 1 : 10;
  sorgu[tip.tarih] = bugun;
  sorgu.include_adult = "false";
  return {
    id: tur.id, ad: tur.ad, type: tip.type, grup: "tur", yerli,
    enCok: 5000, sorgular: [sorgu], yedekSorgular: [],
  };
}

export function satirlariKur(platformlar, turler, numaralar, bugun) {
  return [
    ...platformlar.flatMap((p) => TIPLER.map((tip) => platformSatiri(p, tip, numaralar))),
    {
      id: "seri-filmler", ad: "Seri Filmler", type: "movie", grup: "seri", yerli: false,
      enCok: null, sorgular: [], yedekSorgular: [],
    },
    ...turler.flatMap((t) => TIPLER.map((tip) => turSatiri(t, tip, numaralar, bugun))),
  ];
}
