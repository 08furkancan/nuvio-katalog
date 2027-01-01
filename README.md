# Film ve Dizi Kataloğu

Nuvio'nun ana sayfasına film ve dizi satırları ekleyen katalog eklentisi. Platformlar (Netflix, Disney+, Tabii, Exxen ve diğerleri) ile türler ayrı satırlarda, filmler ve diziler birbirinden ayrı gelir. Listeler her gece kendiliğinden yenilenir.

Eklenti yalnızca liste verir. Video barındırmaz ve izleme bağlantısı içermez.

Platform satırları bütün ülkelerin birleşimidir, ülke listesi her gece TMDB'den alınır. Bir içeriğin satırda olması Türkiye'de o platformda olduğu anlamına gelmez. Sıralama TMDB güncel popülerliğidir. Konu Türkçe, yoksa İngilizce, o da yoksa var olan dildedir.

## Kurulum

1. Kurulum sayfasını aç: `https://<kullanıcı-adı>.github.io/nuvio-katalog/`
2. Oradaki linki kopyala, Nuvio'da **Eklentiler** bölümüne yapıştır.
3. Cinemeta eklentisi yoksa onu da ekle. Ayrıntılar ve IMDb puanı oradan gelir.
4. Nuvio ayarlarında **TMDB** ayarını aç, dili **Türkçe** yap.
5. İstersen platform kutularını **Koleksiyonlar** bölümüne yapıştır. Bu işlem mevcut koleksiyonların yerine geçer, varsa önce dışa aktar.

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
