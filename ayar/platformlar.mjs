// Platform satırları, yayın sırasıyla. yedekBolgeler: asıl bölge boş dönerse denenir.
// kendiYapim: platformun kendi yapımları da listeye katılır.
export const platformlar = [
  { id: "netflix", ad: "Netflix", yerli: false, bolgeler: ["TR"] },
  { id: "prime", ad: "Amazon Prime Video", yerli: false, bolgeler: ["TR"] },
  { id: "disney", ad: "Disney+", yerli: false, bolgeler: ["TR"] },
  { id: "hbomax", ad: "HBO MAX", yerli: false, bolgeler: ["TR"] },
  { id: "appletv", ad: "Apple TV+", yerli: false, bolgeler: ["TR"], yedekBolgeler: ["US"] },
  { id: "hulu", ad: "Hulu", yerli: false, bolgeler: ["US"] },
  { id: "paramount", ad: "Paramount+", yerli: false, bolgeler: ["US"] },
  { id: "peacock", ad: "Peacock", yerli: false, bolgeler: ["US"] },
  { id: "mubi", ad: "Mubi", yerli: false, bolgeler: ["TR"] },
  { id: "tabii", ad: "Tabii", yerli: true, bolgeler: ["TR"], kendiYapim: true },
  { id: "exxen", ad: "Exxen", yerli: true, bolgeler: ["TR"], kendiYapim: true },
  { id: "gain", ad: "GAIN", yerli: true, bolgeler: ["TR"], kendiYapim: true },
  { id: "puhutv", ad: "Puhutv", yerli: true, bolgeler: ["TR"] },
  { id: "tvplus", ad: "TV+", yerli: true, bolgeler: ["TR"] },
];
