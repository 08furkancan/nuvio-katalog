// Kurulum sayfası: tek HTML dosyası, dış kaynak yok.
const kacir = (metin) =>
  String(metin).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const dugme = (hedef, yazi) => `<button type="button" data-hedef="${hedef}">${yazi}</button>
<p class="durum" id="${hedef}-durum" role="status"></p>`;

export function sayfaYap({ koleksiyonJson, guncelleme }) {
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Film ve Dizi Kataloğu: Kurulum</title>
<style>
:root { color-scheme: light dark; --zemin: #f5f5f7; --kart: #fff; --yazi: #1c1c1e; --cizgi: #d1d1d6; --vurgu: #0a5fd0; --uyari: #fff3cd; }
@media (prefers-color-scheme: dark) {
  :root { --zemin: #111113; --kart: #1c1c1f; --yazi: #f2f2f7; --cizgi: #3a3a3e; --vurgu: #2f6fd6; --uyari: #4a3b0b; }
}
* { box-sizing: border-box; }
body { margin: 0; padding: 16px; background: var(--zemin); color: var(--yazi); font: 16px/1.5 system-ui, sans-serif; overflow-wrap: anywhere; }
main { max-width: 560px; margin: 0 auto; }
h1 { font-size: 1.4rem; }
h2 { font-size: 1.1rem; margin: 0 0 8px; }
section { background: var(--kart); border: 1px solid var(--cizgi); border-radius: 12px; padding: 16px; margin-bottom: 16px; }
input, textarea, button { width: 100%; min-height: 44px; border-radius: 8px; font: inherit; }
input, textarea { padding: 8px; border: 1px solid var(--cizgi); background: var(--zemin); color: var(--yazi); }
textarea { height: 120px; font: 13px/1.4 monospace; }
button { margin-top: 8px; border: 0; background: var(--vurgu); color: #fff; font-weight: 600; cursor: pointer; }
.durum { margin: 8px 0 0; }
.durum:empty { display: none; }
.uyari { background: var(--uyari); border-radius: 8px; padding: 12px; margin: 0 0 12px; font-weight: 600; }
footer { font-size: 0.85rem; opacity: 0.8; }
</style>
</head>
<body>
<main>
<h1>Film ve Dizi Kataloğu</h1>
<p>Film ve dizi satırlarını Nuvio'ya eklemek için adımları sırayla yap.</p>

<section>
<h2>1. Linki ekle</h2>
<p>Linki kopyala. Nuvio'da <strong>Eklentiler</strong> bölümünü aç ve oraya yapıştır.</p>
<input id="manifest" readonly aria-label="Katalog linki">
${dugme("manifest", "Linki kopyala")}
</section>

<section>
<h2>2. Cinemeta'yı ekle</h2>
<p>Film ve dizi ayrıntıları buradan gelir. Listelerdeki puan TMDB puanıdır, Nuvio onu IMDb etiketiyle gösterebilir. Nuvio'da zaten varsa bu adımı geç. Yoksa bu linki de <strong>Eklentiler</strong> bölümüne yapıştır.</p>
<input id="cinemeta" readonly aria-label="Cinemeta linki" value="https://v3-cinemeta.strem.io/manifest.json">
${dugme("cinemeta", "Cinemeta linkini kopyala")}
</section>

<section>
<h2>3. Türkçe ayrıntıları aç</h2>
<p>Nuvio ayarlarında <strong>TMDB</strong> ayarını aç ve dili <strong>Türkçe</strong> yap. Nuvio anahtar isterse TMDB anahtarını gir.</p>
</section>

<section>
<p class="uyari">Bu işlem mevcut koleksiyonlarının yerine geçer. Varsa önce dışa aktar.</p>
<h2>4. Platform ve seri kartları (İsteğe bağlı)</h2>
<p>Ana sayfada <strong>Popüler Platformlar</strong>, <strong>Yerli Platformlar</strong> ve <strong>Film Serileri</strong> kartlarını, ayrıca <strong>Vitrin</strong>, <strong>Dünya Sineması</strong>, <strong>Ödüllüler</strong>, <strong>Yıllar</strong>, <strong>Temalar</strong> ve <strong>Stüdyolar</strong> koleksiyonlarını istiyorsan metni kopyala, Nuvio'da <strong>Koleksiyonlar</strong> bölümüne yapıştır. Kartların içi kendiliğinden güncellenir; yeni eklenen serilerin kartını görmek için metni yeniden kopyalamak gerekir. Platform kartları haftanın trendleriyle başlar; içlerinde Popüler, Trend, Yeni, En iyi, Yerli, Yerli yeni ve Yabancı sekmeleri de vardır.</p>
<textarea id="kutular" readonly aria-label="Kart metni">${kacir(koleksiyonJson)}</textarea>
${dugme("kutular", "Kart metnini kopyala")}
</section>

<footer>
<p>Son güncelleme: ${kacir(guncelleme)}</p>
<p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
<p>Platform verisi: JustWatch</p>
</footer>
</main>
<script>
document.getElementById("manifest").value = new URL("manifest.json", location.href).href;
for (const dugme of document.querySelectorAll("button[data-hedef]")) {
  dugme.addEventListener("click", async () => {
    const alan = document.getElementById(dugme.dataset.hedef);
    const durum = document.getElementById(dugme.dataset.hedef + "-durum");
    try {
      await navigator.clipboard.writeText(alan.value);
      durum.textContent = "Kopyalandı.";
    } catch {
      alan.focus();
      alan.select();
      alan.setSelectionRange(0, alan.value.length);
      durum.textContent = "Metin seçildi. Üzerine basılı tutup Kopyala'ya dokun.";
    }
  });
}
</script>
</body>
</html>
`;
}
