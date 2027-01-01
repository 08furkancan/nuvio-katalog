// Güvenlik ağı: küçülen satırı korur, önceki geceyi yayındaki siteden geri okur.
const ZAMAN_ASIMI = 20_000;
const EN_COK_KUCUK_GECE = 2;

export function kararVer(yeniSayi, eski) {
  const koru = Boolean(eski) && yeniSayi * 2 < eski.sayi && eski.kucukGece < EN_COK_KUCUK_GECE;
  return {
    koru,
    kayit: koru ? { sayi: eski.sayi, kucukGece: eski.kucukGece + 1 } : { sayi: yeniSayi, kucukGece: 0 },
  };
}

export function oncekiYayin({ kok, yayinlandi, getir }) {
  if (!yayinlandi) return { kimlikler: async () => ({}), satir: async () => [] };
  if (!kok) throw new Error("SITE_KOKU tanımlı değil: önceki yayın okunamaz");
  const temel = kok.replace(/\/+$/, "");

  // Okunamayan hiçbir şey boş sayılmaz: iş durur.
  async function oku(yol, gecerli) {
    let sorun = "ağ hatası";
    try {
      const yanit = await getir(`${temel}/${yol}`, { signal: AbortSignal.timeout(ZAMAN_ASIMI) });
      if (yanit.ok) {
        sorun = "bozuk içerik";
        const veri = await yanit.json();
        if (gecerli(veri)) return veri;
      } else {
        sorun = `HTTP ${yanit.status}`;
      }
    } catch {
      // sorun yukarıda belirlendi
    }
    throw new Error(`Önceki yayın okunamadı (${yol}): ${sorun}`);
  }

  // siralama verilirse satırın o sekmesi okunur.
  async function satir(type, id, siralama) {
    const sayfa = async (yol) => (await oku(yol, (v) => Array.isArray(v?.metas))).metas;
    const tur = siralama && `genre=${encodeURIComponent(siralama)}`;
    const ek = tur ? `${tur}&` : "";
    const hepsi = await sayfa(`catalog/${type}/${id}${tur ? `/${tur}` : ""}.json`);
    let son = hepsi.length;
    while (son) {
      const metas = await sayfa(`catalog/${type}/${id}/${ek}skip=${hepsi.length}.json`);
      for (const meta of metas) hepsi.push(meta);
      son = metas.length;
    }
    return hepsi;
  }

  return {
    kimlikler: () => oku("durum/kimlikler.json", (v) => v !== null && typeof v === "object" && !Array.isArray(v)),
    satir,
  };
}
