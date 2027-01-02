// Ana sayfadaki kart koleksiyonları. Kart adı hem ekranda görünür hem adreste kullanılır:
// adlar tekil olmalı ve / \ ? % # & : * " < > | içermemeli.
// Kaynak (film / dizi) tarifi: { trend: true } | { sorgu, sira?: "puan" } | { oduller: [...] }

// Sohbet programları ve haber bültenleri dizi listelerine girmez.
const DIZI_DISI = "10763,10767";
// Popülerlik listesinin başına kimsenin oylamadığı yapımlar gelmesin.
const OY = { film: 30, dizi: 10 };

const film = (sorgu, oy = OY.film) => ({ sorgu: { "vote_count.gte": oy, ...sorgu } });
const dizi = (sorgu, oy = OY.dizi) => ({ sorgu: { "vote_count.gte": oy, without_genres: DIZI_DISI, ...sorgu } });
const ikisi = (ad, sorgu) => ({ ad, film: film(sorgu), dizi: dizi(sorgu) });

const ulke = (ad, kod) => ikisi(ad, { with_origin_country: kod });
const tema = (ad, ...kelimeler) => ikisi(ad, { with_keywords: kelimeler.join("|") });
const studyo = (ad, ...sirketler) => ikisi(ad, { with_companies: sirketler.join("|") });
const yillar = (ad, bas, bit) => ({
  ad,
  film: film({ "primary_release_date.gte": `${bas}-01-01`, "primary_release_date.lte": `${bit}-12-31` }),
  dizi: dizi({ "first_air_date.gte": `${bas}-01-01`, "first_air_date.lte": `${bit}-12-31` }),
});
const odul = (ad, { film: f, dizi: d }) => ({ ad, ...(f && { film: { oduller: f } }), ...(d && { dizi: { oduller: d } }) });

// "yeni" kaynaklar son bu kadar günde çıkanları gösterir.
export const YENI_GUN = 60;

export const kartKoleksiyonlari = [
  {
    id: "vitrin", title: "Vitrin", kartlar: [
      { ad: "Haftanın Trendleri", film: { trend: true }, dizi: { trend: true } },
      { ad: "Yeni Çıkanlar", film: { ...film({}, 5), yeni: true }, dizi: { ...dizi({}, 3), yeni: true } },
      { ad: "En Yüksek Puanlılar", film: { ...film({}, 1000), sira: "puan" }, dizi: { ...dizi({}, 400), sira: "puan" } },
    ],
  },
  {
    id: "dunya", title: "Dünya Sineması", kartlar: [
      ikisi("Anime", { with_genres: "16", with_origin_country: "JP" }),
      ulke("Kore", "KR"), ulke("Japonya", "JP"), ulke("Hindistan", "IN"), ulke("Çin", "CN"), ulke("Hong Kong", "HK"),
      ulke("Tayvan", "TW"), ulke("Tayland", "TH"), ulke("İran", "IR"), ulke("İngiltere", "GB"), ulke("Fransa", "FR"),
      ulke("Almanya", "DE"), ulke("İtalya", "IT"), ulke("İspanya", "ES"), ulke("Rusya", "RU"), ulke("Polonya", "PL"),
      ikisi("İskandinavya", { with_origin_country: "SE|DK|NO|FI|IS" }),
      ulke("Meksika", "MX"), ulke("Brezilya", "BR"), ulke("Arjantin", "AR"),
    ],
  },
  {
    id: "oduller", title: "Ödüllüler", kartlar: [
      odul("Oscar En İyi Film", { film: ["oscar-film"] }),
      odul("Oscar En İyi Animasyon", { film: ["oscar-animasyon"] }),
      odul("Oscar En İyi Uluslararası Film", { film: ["oscar-uluslararasi"] }),
      odul("Altın Küre Drama", { film: ["altin-kure-drama"], dizi: ["altin-kure-dizi-drama"] }),
      odul("Altın Küre Komedi ve Müzikal", { film: ["altin-kure-komedi"], dizi: ["altin-kure-dizi-komedi"] }),
      odul("Cannes Altın Palmiye", { film: ["altin-palmiye"] }),
      odul("Berlin Altın Ayı", { film: ["altin-ayi"] }),
      odul("Venedik Altın Aslan", { film: ["altin-aslan"] }),
      odul("BAFTA En İyi Film", { film: ["bafta"] }),
      odul("Emmy En İyi Drama", { dizi: ["emmy-drama"] }),
      odul("Emmy En İyi Komedi", { dizi: ["emmy-komedi"] }),
      odul("Emmy En İyi Mini Dizi", { dizi: ["emmy-mini"] }),
    ],
  },
  {
    id: "yillar", title: "Yıllar", kartlar: [
      yillar("2020'ler", 2020, 2029), yillar("2010'lar", 2010, 2019), yillar("2000'ler", 2000, 2009),
      yillar("1990'lar", 1990, 1999), yillar("1980'ler", 1980, 1989), yillar("1970'ler", 1970, 1979),
      yillar("1960'lar", 1960, 1969), yillar("1950'ler", 1950, 1959), yillar("1940'lar", 1940, 1949),
      yillar("1930'lar", 1930, 1939),
    ],
  },
  {
    id: "temalar", title: "Temalar", kartlar: [
      tema("Uzay", 9882, 3801), tema("Zaman Yolculuğu", 4379, 10854), tema("Yapay Zekâ ve Robotlar", 310, 14544),
      tema("Uzaylılar", 9951, 14909), tema("Distopya", 4565), tema("Kıyamet Sonrası", 4458), tema("Hayatta Kalma", 10349),
      tema("Felaket", 10617), tema("Süper Kahraman", 9715), tema("Çizgi Romandan", 9717), tema("Oyundan Uyarlama", 41645),
      tema("Kitaptan Uyarlama", 818), tema("Gerçek Hikâye", 9672), tema("Soygun", 10051), tema("Seri Katil", 10714),
      tema("Dedektif", 703, 12570), tema("Ajanlar", 470), tema("Mafya ve Gangster", 10391, 3149), tema("Hapishane", 378),
      tema("İntikam", 9748), tema("Suikastçı", 782), tema("Kaçırılma", 1930), tema("Komplo", 10410), tema("Mahkeme", 33519, 10909),
      tema("Siyaset", 6078), tema("Gazetecilik", 917), tema("Hacker", 2157, 4563), tema("Dövüş Sanatları", 779),
      tema("Samuray ve Ninja", 1462, 10278), tema("Vampir", 3133), tema("Kurt Adam", 12564), tema("Zombi", 12377),
      tema("Cadı ve Büyü", 616, 2343), tema("Hayalet", 162846, 3358), tema("Şeytan Çıkarma", 2626), tema("Canavar", 1299),
      tema("Maskeli Katil", 12339), tema("Buluntu Film", 163053), tema("Dinozor", 12616), tema("Ejderha", 12554),
      tema("Mitoloji", 2035), tema("Korsan ve Hazine", 12988, 6956), tema("Deniz ve Denizaltı", 339, 658, 15097),
      tema("Uçak", 3800), tema("Araba Yarışı", 830), tema("Yol Hikâyesi", 7312), tema("Orman ve Dağ", 10787, 1262),
      tema("Lise", 6270), tema("Dostluk", 6054), tema("Düğün", 13027), tema("Köpek", 15162), tema("Yemek", 1918),
      tema("Müzik ve Dans", 283297, 1691), tema("Futbol", 13042), tema("Basketbol", 6496), tema("Boks", 209476),
      tema("Satranç", 316), tema("Kumar", 383, 585), tema("Hastane", 208788), tema("Yılbaşı", 207317),
      tema("Cadılar Bayramı", 3335),
    ],
  },
  {
    id: "studyolar", title: "Stüdyolar", kartlar: [
      studyo("Marvel", 420), studyo("DC", 184898, 9993), studyo("Pixar", 3), studyo("Disney", 2, 6125),
      studyo("DreamWorks", 521), studyo("Illumination", 6704), studyo("Sony Animation", 2251), studyo("Studio Ghibli", 10342),
      studyo("Lucasfilm", 1), studyo("A24", 41077), studyo("Neon", 90733), studyo("Blumhouse", 3172), studyo("Warner Bros", 174),
      studyo("Universal", 33), studyo("Paramount Pictures", 4), studyo("Columbia", 5), studyo("20th Century", 25, 127928),
      studyo("Searchlight", 43, 127929), studyo("Lionsgate", 1632), studyo("Legendary", 923), studyo("New Line", 12),
      studyo("MGM", 21), studyo("Miramax", 14), studyo("Focus", 10146), studyo("Working Title", 10163), studyo("StudioCanal", 694),
      studyo("Hammer", 1314), studyo("TOHO", 882), studyo("BKM", 25350, 15268), studyo("Ay Yapım", 43853),
    ],
  },
];
