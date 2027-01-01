// İçeriklerin yayın kimliği (tt ya da tmdb:) ve geceden geceye taşınan kayıtları.
const CINEMETA = "https://v3-cinemeta.strem.io/meta";
const TMDB_SINIRI = 20;
const CINEMETA_SINIRI = 10;
const ZAMAN_ASIMI = 15000;
const BILDIRIM_ARASI = 5000;
const BOS_OMUR = 30;
const DOLU_OMUR = 90;

function sinirla(sinir) {
  let calisan = 0;
  const sira = [];
  return async (is) => {
    if (calisan >= sinir) await new Promise((devam) => sira.push(devam));
    else calisan++;
    try {
      return await is();
    } finally {
      // Yer, sıradaki varsa ona devredilir.
      if (sira.length) sira.shift()();
      else calisan--;
    }
  };
}

export function kimlikDefteri({ tmdb, getir, eski = {}, bugun, bildir = () => {} }) {
  const kayitlar = new Map(Object.entries(eski));
  const sorulan = new Map();
  const denetlenen = new Map();
  const tmdbSirasi = sinirla(TMDB_SINIRI);
  const cinemetaSirasi = sinirla(CINEMETA_SINIRI);

  const taze = (kayit) =>
    (Date.parse(bugun) - Date.parse(kayit.g)) / 86400000 < (kayit.i ? DOLU_OMUR : BOS_OMUR);

  const birKez = (harita, anahtar, is) => {
    if (!harita.has(anahtar)) harita.set(anahtar, is());
    return harita.get(anahtar);
  };

  async function tmdbdenSor(anahtar, { type, tmdb: no }) {
    const yol = type === "movie" ? `/movie/${no}` : `/tv/${no}/external_ids`;
    const yanit = await tmdbSirasi(() => tmdb.al(yol));
    const tt = /^tt\d+$/.test(yanit?.imdb_id ?? "") ? yanit.imdb_id : null;
    kayitlar.set(anahtar, { i: tt, s: yanit?.belongs_to_collection?.id ?? null, g: bugun });
  }

  // true/false: Cinemeta'da var/yok. undefined: ulaşılamadı.
  async function cinemetadaVar(type, tt) {
    try {
      const yanit = await getir(`${CINEMETA}/${type}/${tt}.json`, { signal: AbortSignal.timeout(ZAMAN_ASIMI) });
      if (yanit.status === 404) return false;
      if (!yanit.ok) return undefined;
      return Boolean((await yanit.json())?.meta?.id);
    } catch {
      return undefined;
    }
  }

  async function cinemetaDenetle(anahtar, type) {
    const var_ = await cinemetaSirasi(() => cinemetadaVar(type, kayitlar.get(anahtar).i));
    if (var_ !== undefined) kayitlar.set(anahtar, { ...kayitlar.get(anahtar), c: var_ });
  }

  async function kimlikBul(anahtar, oge, yerli) {
    const kayit = kayitlar.get(anahtar);
    if (!kayit || !taze(kayit)) await birKez(sorulan, anahtar, () => tmdbdenSor(anahtar, oge));
    const { i, c } = kayitlar.get(anahtar);
    if (yerli && i && c === undefined) {
      await birKez(denetlenen, anahtar, () => cinemetaDenetle(anahtar, oge.type));
    }
    const son = kayitlar.get(anahtar);
    return son.i && son.c !== false ? son.i : `tmdb:${oge.tmdb}`;
  }

  async function coz(ogeler, { yerli }) {
    const tekil = new Map(ogeler.map((o) => [`${o.type}:${o.tmdb}`, o]));
    const sonuc = new Map([...tekil.keys()].map((anahtar) => [anahtar, undefined]));
    // Sabit sayıda işçi aynı listeden çeker: bekleyen istek birikmez.
    const kalan = tekil.entries();
    let durdu = false;
    let biten = 0;
    const isci = async () => {
      for (const [anahtar, oge] of kalan) {
        if (durdu) return;
        try {
          sonuc.set(anahtar, await kimlikBul(anahtar, oge, yerli));
          if (++biten % BILDIRIM_ARASI === 0) bildir(`Kimlikler: ${biten}/${tekil.size}`);
        } catch (hata) {
          durdu = true;
          throw hata;
        }
      }
    };
    await Promise.all(Array.from({ length: TMDB_SINIRI }, isci));
    return sonuc;
  }

  return {
    coz,
    seri: (tmdbId) => kayitlar.get(`movie:${tmdbId}`)?.s ?? null,
    disaAktar: () => Object.fromEntries(kayitlar),
  };
}
