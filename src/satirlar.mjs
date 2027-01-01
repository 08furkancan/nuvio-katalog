// Ayarlardan sıralı satır listesini ve TMDB discover sorgularını kurar.
const TIPLER = [
  { type: "movie", alan: "film", tarih: "primary_release_date", yapimci: "with_companies", numara: "sirket" },
  { type: "series", alan: "dizi", tarih: "first_air_date", yapimci: "with_networks", numara: "ag" },
];
const YENI_GUN = 60;

// TR önce, sonrası alfabetik.
const ulkeSirasi = (a, b) => (b === "TR") - (a === "TR") || a.localeCompare(b);

function platformSatiri(platform, tip, numaralar, bugun, bolgeler) {
  const harita = bolgeler[tip.type];
  const ulkeler = new Map(); // ülke -> o ülkede bulunan sağlayıcı numaraları
  for (const no of numaralar.saglayici[platform.id] ?? []) {
    for (const ulke of (harita instanceof Map ? harita.get(no) : harita[no]) ?? []) {
      if (!ulkeler.has(ulke)) ulkeler.set(ulke, []);
      ulkeler.get(ulke).push(no);
    }
  }
  const sorgular = [...ulkeler.keys()].sort(ulkeSirasi).map((ulke) => ({
    watch_region: ulke,
    with_watch_providers: ulkeler.get(ulke).join("|"),
    with_watch_monetization_types: "flatrate|free|ads",
    include_adult: "false",
  }));
  // Stüdyonun Türkiye'de bu platformda olan filmleri; listeye öğe katmaz, yalnız yerleştirmede kullanılır.
  const studyolar = tip.type === "movie" ? numaralar.studyo?.[platform.id] : undefined;
  const trSorgusu = sorgular.find((s) => s.watch_region === "TR");
  const studyo = studyolar?.length && trSorgusu ? { ...trSorgusu, with_companies: studyolar.join("|") } : null;
  const kendi = numaralar[tip.numara][platform.id];
  if (kendi?.length) {
    // Yabancı platformların henüz çıkmamış duyuruları listeye girmesin.
    const sinir = platform.yerli ? {} : { [`${tip.tarih}.lte`]: bugun };
    sorgular.push({ [tip.yapimci]: kendi.join("|"), ...sinir, include_adult: "false" });
  }
  return {
    id: platform.id, ad: platform.ad, type: tip.type, grup: "platform", yerli: platform.yerli,
    enCok: null, sorgular, studyo,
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
  sorgu[`${tip.tarih}.lte`] = bugun;
  sorgu.include_adult = "false";
  // Yeni çıkanlar popülerlik sınırına takılmadan görünsün.
  const yeniBas = new Date(Date.parse(bugun) - YENI_GUN * 86400000).toISOString().slice(0, 10);
  return {
    id: tur.id, ad: tur.ad, type: tip.type, grup: "tur", yerli: tur.id === "tur-yerli",
    enCok: 5000, sorgular: [sorgu, { ...sorgu, [`${tip.tarih}.gte`]: yeniBas }],
  };
}

export function satirlariKur(platformlar, turler, numaralar, bugun, bolgeler) {
  return [
    ...platformlar.flatMap((p) => TIPLER.map((tip) => platformSatiri(p, tip, numaralar, bugun, bolgeler))),
    ...turler.flatMap((t) => TIPLER.map((tip) => turSatiri(t, tip, numaralar, bugun))),
  ];
}
