// TMDB'nin parçaladığı ya da eksik bıraktığı seriler: ana seri numarası -> eklenecekler.
// seriler: karta katılan TMDB serileri (yeni filmleri kendiliğinden gelir), filmler: serisi olmayan tek filmler.
export const seriEkleri = new Map([
  [10, { filmler: [12180, 330459, 348350, 1228710] }], // Yıldız Savaşları: Klon Savaşları, Rogue One, Solo, Mandalorian
  [263, { ad: "Batman", seriler: [120794, 948485], filmler: [209112] }], // 1989-1997, The Batman, Batman v Superman
  [556, { ad: "Örümcek Adam", seriler: [125574, 531241, 573436] }], // İnanılmaz, Yenilmezler, Örümcek Evreni
  [748, { seriler: [453993], filmler: [340102] }], // X-Men: Wolverine, Yeni Mutantlar
  [1241, { seriler: [435259] }], // Harry Potter: Fantastik Canavarlar
  [2150, { seriler: [94602] }], // Şrek: Çizmeli Kedi
  [10194, { filmler: [718789] }], // Oyuncak Hikayesi: Lightyear
  [131635, { seriler: [1701563] }], // Açlık Oyunları: önceki dönem
  [404609, { filmler: [541671] }], // John Wick: Ballerina
]);
