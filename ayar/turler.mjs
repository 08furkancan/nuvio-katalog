// Tür satırları, yayın sırasıyla. tur: TMDB tür numarası ("|" herhangi biri), kelimeler: herhangi biri,
// haric: dışlanan kelimeler, ulke: yapım ülkesi. tur ile kelimeler birlikteyse ikisi de aranır.
const MACERA = ["adventure", "treasure hunt", "quest", "expedition", "survival", "pirate"];
const BILIM = ["space", "alien", "time travel", "robot", "dystopia", "artificial intelligence (a.i.)", "spacecraft",
  "cyberpunk", "superhero", "parallel universe"];
const FANTASTIK = ["magic", "dragon", "witch", "vampire", "mythology", "supernatural", "high fantasy",
  "sword and sorcery", "fairy tale", "demon"];
const SAVAS = ["war", "world war i", "world war ii", "military", "soldier", "army"];

// Film ve dizide aynı tanımı kullanan satır.
const ayni = (id, ad, tanim) => ({ id, ad, film: tanim, dizi: tanim });

export const turler = [
  { id: "tur-aksiyon", ad: "Aksiyon", film: { tur: "28" }, dizi: { tur: "10759", haric: MACERA } },
  ayni("tur-animasyon", "Animasyon", { tur: "16" }),
  ayni("tur-belgesel", "Belgesel", { tur: "99" }),
  { id: "tur-bilim-kurgu", ad: "Bilim Kurgu", film: { tur: "878" }, dizi: { tur: "10765", kelimeler: BILIM } },
  ayni("tur-biyografi", "Biyografi", { kelimeler: ["biography"] }),
  ayni("tur-gizem", "Dedektif/Gizem", { tur: "9648" }),
  ayni("tur-drama", "Drama", { tur: "18" }),
  ayni("tur-epik", "Epik/Destansı", { kelimeler: ["sword and sandal", "historical epic", "sword and sorcery",
    "ancient rome", "roman empire", "ancient greece", "ancient world", "gladiator", "crusade"] }),
  {
    id: "tur-erotik", ad: "Erotik",
    film: { kelimeler: ["erotic movie", "erotic thriller", "eroticism"] },
    dizi: { kelimeler: ["erotic thriller", "eroticism"] },
  },
  { id: "tur-fantastik", ad: "Fantastik", film: { tur: "14" }, dizi: { tur: "10765", kelimeler: FANTASTIK } },
  {
    id: "tur-genclik", ad: "Gençlik",
    film: { kelimeler: ["coming of age", "teen movie", "high school"] },
    dizi: { kelimeler: ["coming of age", "teen drama", "high school"] },
  },
  {
    id: "tur-gerilim", ad: "Gerilim",
    film: { tur: "53" },
    dizi: { kelimeler: ["thriller", "suspense", "psychological thriller"] },
  },
  ayni("tur-kara-film", "Kara Film", { kelimeler: ["film noir", "neo-noir"] }),
  ayni("tur-komedi", "Komedi", { tur: "35" }),
  {
    id: "tur-korku", ad: "Korku",
    film: { tur: "27" },
    dizi: { kelimeler: ["horror", "supernatural horror", "slasher"] },
  },
  { id: "tur-macera", ad: "Macera", film: { tur: "12" }, dizi: { tur: "10759", kelimeler: MACERA } },
  ayni("tur-muzikal", "Müzikal", { kelimeler: ["musical"] }),
  ayni("tur-suc", "Polisiye/Suç", { tur: "80" }),
  ayni("tur-psikolojik", "Psikolojik", {
    kelimeler: ["psychological thriller", "psychological drama", "psychological horror"],
  }),
  {
    id: "tur-romantik", ad: "Romantik",
    film: { tur: "10749" },
    dizi: { kelimeler: ["romance", "love", "romantic comedy"] },
  },
  { id: "tur-savas", ad: "Savaş", film: { tur: "10752" }, dizi: { tur: "10768", kelimeler: SAVAS } },
  ayni("tur-spor", "Spor", { kelimeler: ["sports"] }),
  {
    id: "tur-tarihi", ad: "Tarihi/Dönemsel",
    film: { tur: "36" },
    dizi: { kelimeler: ["historical drama", "period drama", "costume drama"] },
  },
  ayni("tur-vahsi-bati", "Vahşi Batı", { tur: "37" }),
  ayni("tur-yerli", "Yerli/Bölgesel", { ulke: "TR" }),
  ayni("tur-zombi", "Zombi/Kıyamet Sonrası", {
    kelimeler: ["zombie", "post-apocalyptic future", "zombie apocalypse"],
  }),
];
