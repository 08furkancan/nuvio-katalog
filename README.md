# Film ve Dizi Kataloğu

Nuvio'nun ana sayfasına film ve dizi satırları ekleyen katalog eklentisi. Platformlar (Netflix, Disney+, Tabii, Exxen ve diğerleri) ile türler ayrı satırlarda, filmler ve diziler birbirinden ayrı gelir. Listeler her gece kendiliğinden yenilenir.

Eklenti yalnızca liste verir. Video barındırmaz ve izleme bağlantısı içermez.

Platform satırları bütün ülkelerden toplanır, ülke listesi her gece TMDB'den alınır. Her içerik tek platformda görünür: önce kendi platformu, değilse Türkiye'de bulunduğu platform (film Türkiye'de birden çok platformdaysa stüdyosununki: Warner filmleri HBO Max, Disney filmleri Disney+), o da yoksa en çok ülkede sunan platform. Tür satırları TMDB güncel popülerliğine göre sıralanır. Platform satırları haftanın trendleriyle başlar, kalanlar popülerlik sırasındadır; yalnızca Türkiye'de olmayan ve az ülkede bulunan içerikler geriye düşer. Konu Türkçe, yoksa İngilizce, o da yoksa var olan dildedir.

Platform kartlarında sıralama sekmeleri de vardır. Popüler, TMDB popülerliğine göredir. Trend haftanın trend sırasıdır. Yeni, ilk çıkış ya da ilk yayın tarihine göredir (yeni sezon sayılmaz) ve en popüler 2000 içerik arasından seçilir. En iyi, oy sayısıyla ağırlıklandırılmış puana göredir. Yerli ve Yabancı yapımın kaynağına göre ayırır, Yerli yeni yerlilerin en yenileridir. Her sekmede en çok 500 içerik bulunur; az içerikli sekme gösterilmez.

Koleksiyonlarda ayrıca Vitrin (trendler, yeni çıkanlar, en yüksek puanlılar), Dünya Sineması, Ödüllüler, Yıllar, Temalar ve Stüdyolar kartları vardır. 10'dan az içeriği olan kart gösterilmez.

## Kurulum

1. Kurulum sayfasını aç: `https://<kullanıcı-adı>.github.io/nuvio-katalog/`
2. Oradaki linki kopyala, Nuvio'da **Eklentiler** bölümüne yapıştır.
3. Cinemeta eklentisi yoksa onu da ekle. Ayrıntılar oradan gelir. Listelerdeki puan TMDB puanıdır, Nuvio onu IMDb etiketiyle gösterebilir.
4. Nuvio ayarlarında **TMDB** ayarını aç, dili **Türkçe** yap.
5. İstersen platform, seri, Vitrin, Dünya Sineması, Ödüllüler, Yıllar, Temalar ve Stüdyolar kartlarının metnini **Koleksiyonlar** bölümüne yapıştır. Bu işlem mevcut koleksiyonların yerine geçer, varsa önce dışa aktar.

## Nasıl güncellenir

GitHub her gece Türkiye saatiyle 03:37'den sonra listeleri TMDB'den yeniden üretir. Bir hata olursa yayın değişmez, son çalışan listeler kalır. Elle başlatmak için: **Actions > Gece güncellemesi > Run workflow**.

İş, deponun `TMDB_KEY` adlı gizli alanındaki TMDB anahtarını kullanır (**Settings > Secrets and variables > Actions**).

## Bilgisayarda çalıştırma

Node.js 22 veya üstü gerekir. Başka kurulum yoktur.

```
npm test
npm run uret
node araclar/denetle.mjs site
```

`npm run uret`, anahtarı `TMDB_KEY` ortam değişkeninden veya depoya eklenmeyen `.env` dosyasından okur. İlk üretim birkaç saati bulabilir.

## Kaynaklar

This product uses the TMDB API but is not endorsed or certified by TMDB.

Platform verisi JustWatch kaynaklıdır ve TMDB üzerinden gelir.
