// TMDB istemcisi: hız sınırı ve yeniden deneme. Hata metinlerine anahtar ve tam adres yazılmaz.
const KOK = "https://api.themoviedb.org/3";
const ZAMAN_ASIMI = 20_000;
const ARALAR = [1000, 2000, 4000, 8000];

export function tmdbIstemcisi({
  anahtar,
  getir = fetch,
  bekle = (ms) => new Promise((coz) => setTimeout(coz, ms)),
  saniyede = 35,
  simdi = Date.now,
}) {
  const v3 = anahtar.length === 32;
  const basliklar = { accept: "application/json" };
  if (!v3) basliklar.Authorization = `Bearer ${anahtar}`;

  const gidenler = []; // son 1 saniyedeki istek zamanları
  let sira = Promise.resolve();

  // Eşzamanlı çağrılar tek kuyrukta izin alır.
  function izinAl() {
    const izin = sira.then(async () => {
      for (;;) {
        const an = simdi();
        while (gidenler.length && an - gidenler[0] >= 1000) gidenler.shift();
        if (gidenler.length < saniyede) break;
        await bekle(gidenler[0] + 1000 - an);
      }
      gidenler.push(simdi());
    });
    sira = izin.catch(() => {});
    return izin;
  }

  async function al(yol, parametreler = {}) {
    const url = new URL(KOK + yol);
    for (const [ad, deger] of Object.entries(parametreler)) {
      if (deger !== undefined) url.searchParams.set(ad, deger);
    }
    if (v3) url.searchParams.set("api_key", anahtar);

    for (let deneme = 0; ; deneme++) {
      await izinAl();
      let sorun;
      let ara = ARALAR[deneme];
      let yanit;
      try {
        yanit = await getir(url.href, { headers: basliklar, signal: AbortSignal.timeout(ZAMAN_ASIMI) });
        if (yanit.ok) return await yanit.json();
      } catch {
        yanit = undefined; // ağ hatası, zaman aşımı veya yarım gövde
        sorun = "ağ hatası";
      }
      if (yanit) {
        if (yanit.status === 404) return null;
        if (yanit.status === 401) throw new Error("TMDB anahtarı geçersiz (401)");
        sorun = `HTTP ${yanit.status}`;
        if (yanit.status === 429) {
          const saniye = Number(yanit.headers.get("retry-after"));
          if (saniye > 0) ara = saniye * 1000;
        } else if (yanit.status < 500) {
          throw new Error(`TMDB isteği başarısız (${yol}): ${sorun}`);
        }
      }
      if (deneme === ARALAR.length) throw new Error(`TMDB isteği başarısız (${yol}): ${sorun}`);
      await bekle(ara);
    }
  }

  return { al };
}
