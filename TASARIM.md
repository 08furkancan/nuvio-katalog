# Nuvio katalog eklentisi: tasarım

Tarih: 01.01.2027. Durum: kullanıcı onayladı (01.01.2027). Yapım planı: [PLAN.md](PLAN.md).

## Ne istiyoruz, neden

Kullanıcı, Nuvio'nun ana sayfasında TVMatik'teki gibi dolu ve düzenli satırlar istiyor: önce platformlar, sonra türler, filmler ve diziler ayrı. Eklentiyi bir **link** olarak alacak ve kendi Nuvio hesabına kendisi ekleyecek.

Kullanıcının sözü: "içi dolu olması lazım ve doğru verilerle hep te güncel kalması lazım".

## Hedefler

1. Tek link. Nuvio'da Eklentiler bölümüne yapıştırılır, satırlar ana sayfaya gelir.
2. Bilgisayar kapalıyken de çalışır. Aylık ücret yok.
3. Satırlar aşağıdaki sırada, filmler ve diziler ayrı.
4. Listeler her gece kendiliğinden yenilenir.
5. Postere basınca Nuvio'nun ayrıntı sayfası dolu açılır: IMDb puanı, yönetmen, konu, oyuncular, fragman, bölümler, benzerler.

## Hedef dışı

- Nuvio'nun kodunu değiştirmek. Perde uygulaması bu işin parçası değildir.
- Film veya dizi oynatma bağlantısı vermek. Bu eklenti yalnızca liste verir.
- Nuvio'nun ekran tasarımını değiştirmek.

## Bunlar olursa başarısız sayılır

- Satırın boş, yarım ya da yanlış platformun içeriğiyle dolu olması.
- Bir gece hata çıkınca çalışan listelerin silinmesi.
- Kullanıcının bilgisayarını açık tutmak zorunda kalması.
- TMDB puanının "IMDb puanı" diye gösterilmesi.

## Kısıtlar

**Nuvio** (NuvioMedia/NuvioMobile, `cmp-rewrite` dalı, 01.01.2027'de kaynaktan okundu)

- Liste adresi: `{kök}/catalog/{type}/{id}.json`, sonraki sayfalar `{kök}/catalog/{type}/{id}/skip={n}.json`. `type`: `movie` veya `series`.
- `skip`, gelen öğe sayısı kadar artar. Sayfa boyu 100 olmalı, liste `{"metas":[]}` dönen bir sayfayla bitmeli. Son sayfadan sonraki adres için de boş bir dosya üretilmeli, yoksa 404 hatası oluşur.
- Katalogda `extra: [{"name":"skip"}]` yoksa yalnızca ilk sayfa okunur.
- Ana sayfa her satırın ilk sayfasını indirir, 18 öğesini gösterir, satırları dörderli yükler. Boş satır gösterilmez.
- Nuvio satır adının yanına türü kendisi ekleyebilir (`showCatalogType`, varsayılan açık).
- Öğeden okunanlar: `id`, `type`, `name`, `poster`, `background`, `logo`, `description`, `releaseInfo`, `released`, `genres`, `imdbRating`.
- Koleksiyon içe aktarma yalnızca yapıştırılan JSON metnini alır ve **mevcut koleksiyonların yerine geçer**.
- Ayrıntı sayfası, `tt...` kimliği için ayrıntı veren bir eklenti ister (ör. Cinemeta). Hiçbiri yoksa `tt` kimliği açılmaz. Nuvio'nun TMDB ayarı açıksa konu, oyuncu, fragman, bölüm ve benzerler seçilen dilde gelir. Cinemeta'dan gelen IMDb puanı korunur.

**GitHub**

- Pages sitesi en çok 1 GB, aylık 100 GB esnek trafik sınırı.
- Herkese açık depoda Actions ücretsiz, iş başına 6 saat. 60 gün depo etkinliği olmazsa zamanlanmış iş durur.

**Veri kaynakları**

- TMDB: saniyede yaklaşık 40 istek. Ticari olmayan kullanım ücretsiz. Şu cümle gösterilmeli: "This product uses the TMDB API but is not endorsed or certified by TMDB." Platform verisi JustWatch kaynaklıdır, o da belirtilmeli.
- IMDb günlük dosyaları herkese açık yerde yeniden yayımlanamaz. Bu eklenti IMDb verisi **yayımlamaz**.

## Yaklaşımlar

| Yol | Artısı | Eksisi |
|---|---|---|
| **A. GitHub'da hazır listeler (seçilen)** | Ücretsiz, bilgisayar gerekmez, hızlı, bozulacak sunucu yok | Listeler gecelik, anlık değil |
| B. Sürekli çalışan kiralık sunucu | Anlık veri, arama yapabilir | Aylık ücret ve bakım |
| C. Yalnızca Nuvio koleksiyonları, eklentisiz | Kurulacak bir şey yok | Tek link olmaz, tür satırları ve yerli platformlar eksik kalır |

Kullanıcı bilgisayarının açık kalmasını istemediği ve link istediği için A seçildi. GitHub hesabı var.

## Nasıl çalışır

1. GitHub her gece TMDB'den listeleri çeker.
2. Her film ve dizi için `tt...` kimliğini bulur. Bulunanları saklar, ertesi gece yalnızca yenileri sorar. Kimliği bulunamayanlar 7 gün sonra yeniden sorulur.
3. Listeleri 100'lük dosyalara böler, kontrol eder ve yayınlar.
4. Nuvio bu dosyaları linkten okur.

Afişi olmayan içerik listeye girmez. Kimlik kuralı:

- Normalde `tt...` kimliği kullanılır.
- `tt` kimliği yoksa `tmdb:{numara}` kullanılır. Yerli platform ve Yerli/Bölgesel satırlarındaki içerik ayrıca Cinemeta'da aranır, orada yoksa yine `tmdb:` kullanılır. Nuvio bu kimliği kendi TMDB ayarıyla açabiliyor.
- **Bilinen sınır:** bu az sayıdaki içerikte bölüm listesi gelmez ve Nuvio, IMDb puanı yerine TMDB puanı gösterir. Bu Nuvio'nun davranışıdır, eklentiden düzeltilemez.

## Satırlar ve sırası

"Ayrı" yazan her satır iki satırdır, alt alta: önce Filmler, hemen altında Diziler (Netflix film, Netflix dizi, Prime film...). Kullanıcı sırayı Nuvio'dan değiştirebilir.

1. **Popüler Platformlar**, **Yerli Platformlar** ve **En İyi Film Serileri**: kartlar. Bunlar Nuvio koleksiyonudur ve kurulumda yapıştırılır. Platform kartına basınca o platformun filmleri ve dizileri, seri kartına basınca serinin filmleri açılır. Platform kartları geniştir ve resimleri bizimdir (`ayar/kart`), çünkü Nuvio geniş kartta resmi kırpıyor. Seri ölçütü: çıkmış en az 3 film, toplam en az 10.000 oy ve oy ağırlıklı en az 6,5 puan; toplam oya göre en çok 30 seri. TMDB'nin parçaladığı seriler (ör. Örümcek Adam) `ayar/seriler.mjs` ile tek kartta birleşir. Seri kartı TMDB'ye değil eklentinin kendi kataloğuna bağlanır, çünkü filmler çıkış sırasıyla gelmelidir; bir kez yayınlanan seri kataloğu, yapıştırılmış kart boş kalmasın diye sonraki gecelerde de üretilir.
2. **Platform satırları** (ayrı): Netflix, Amazon Prime Video, Disney+, HBO MAX, Apple TV+, Hulu, Paramount+, Peacock, Mubi, Tabii, Exxen, GAIN, Puhutv, TV+.
3. **Türler** (ayrı): Aksiyon, Animasyon, Belgesel, Bilim Kurgu, Biyografi, Dedektif/Gizem, Drama, Epik/Destansı, Erotik, Fantastik, Gençlik, Gerilim, Kara Film, Komedi, Korku, Macera, Müzikal, Polisiye/Suç, Psikolojik, Romantik, Savaş, Spor, Tarihi/Dönemsel, Vahşi Batı, Yerli/Bölgesel, Zombi/Kıyamet Sonrası.

Satır adı "Netflix", "Korku" gibi yazılır, film/dizi ayrımını Nuvio'nun tür eki gösterir. Kimlikler kalıcıdır (`netflix`, `tur-korku`), sonradan değiştirilmez, çünkü Nuvio sıralama tercihlerini kimliğe bağlar.

### Platform verisi nereden

- Platform satırları bütün ülkelerin birleşimidir. Ülke listesi her gece TMDB'den alınır. Yalnızca abonelikle veya ücretsiz izlenenler girer, kiralık ve satılık girmez.
- Bir içeriğin satırda olması Türkiye'de o platformda olduğu anlamına gelmez.
- Platformun kendi yapımları (dizilerde ağ, Tabii, Exxen ve GAIN'in filmlerinde yapımcı şirket) listeye eklenir. Yabancı platformlarda henüz çıkmamış olanlar girmez.
- Hiçbir kaynağı olmayan ya da az içerikli satır kısa kalır, alakasız içerikle doldurulmaz.
- BluTV, HBO MAX'e dönüştü. Ayrı satırı yoktur, içeriği HBO MAX'tedir.

### Tür verisi nereden

- TMDB'de türü olanlar türle çekilir. Olmayanlar (Biyografi, Epik, Erotik, Gençlik, Kara Film, Psikolojik, Spor, Zombi ve dizilerde Korku, Gerilim, Romantik, Tarihi, Müzikal) anahtar kelimelerle çekilir.
- TMDB dizilerde bazı türleri birleştirir: Aksiyon+Macera, Bilim Kurgu+Fantastik, Savaş+Politika. Bu satırlar aynı çıkmasın diye dizilerde anahtar kelimeyle ayrılır.
- Müzikal filmlerde de anahtar kelime kullanılır, çünkü TMDB'nin "Müzik" türü konser kayıtlarını da içerir.
- Yerli/Bölgesel: Türkiye yapımları.
- Erotik: yalnızca ana akım filmler. TMDB'nin yetişkin içerik işaretlediği hiçbir şey hiçbir satıra girmez.

### Doluluk ve sıralama

- Platform satırlarında listenin tamamı, tür satırlarında sorgu başına en çok 5.000 içerik (ana liste ve son 60 günde çıkanlar). TMDB bir sorguda en çok 10.000 sonuç verir, aşan liste yıllara bölünerek çekilir.
- Sıra: türlerde TMDB güncel popülerliği; platformlarda da popülerlik, ama platformun kendi yapımı olmayan ve Türkiye'de bulunmayan içerikte ülke payıyla çarpılır. Oy eşiği yoktur, yeni çıkanlar hemen görünür.
- Her içerik tek platform satırında durur (`src/yerlestir.mjs`): platformun kendi yapımı → Türkiye'de bulunduğu platform → filmlerde stüdyosunun platformu → en çok ülkede sunan platform. Stüdyo adımı yalnız Türkiye'de birden çok platformda olan filmde işler; numaralar `ayar/numaralar.json` içinde `studyo` altındadır. Kendi yapımı dizilerde ağdan, filmlerde yapımcı şirketten anlaşılır.
- İçeriği olmayan satır boş liste olarak yayınlanır, Nuvio boş satırı kendisi gizler. Böylece platform kartları hiçbir zaman kayıp listeye bağlanmaz. 20'den az içeriği olan satır gecelik raporda uyarı olarak görünür.
- Türkçe ad ve konu kullanılır. Türkçe konu yoksa İngilizcesi, o da yoksa var olan herhangi bir dildeki.

## Ayrıntı sayfası

Eklenti kendi ayrıntı verisini vermez, Nuvio'nun hazır sayfası kullanılır:

- **Cinemeta** eklentisi: gerçek IMDb puanı ve temel bilgiler.
- Nuvio'nun **TMDB ayarı**, dil Türkçe: konu, oyuncular, yönetmen, fragman, bölümler, benzerler.

Satırlardaki afişlerde puan yoktur. Eklenti `imdbRating` alanını boş bırakır, yerine TMDB puanı koymaz.

## Güncellik ve güvenlik ağı

- Gecelik iş hata verirse hiçbir şey yayınlanmaz, son çalışan listeler kalır. GitHub e-postayla haber verir.
- Bir satır önceki geceye göre yarıdan fazla küçülürse o satırın eski hâli korunur ve raporda yazılır. Üç gece üst üste küçük kalırsa yeni hâli kabul edilir. Platform kuralı değişince (`PLATFORM_KURALI`) platform satırları o gece kıyaslanmaz.
- Gecelik iş depoya küçük bir durum kaydı yazar. Böylece 60 günlük durma kuralı işlemez.
- TMDB anahtarı yalnızca GitHub'ın gizli alanında durur. Koda, kayıtlara veya yayınlanan dosyalara yazılmaz.

## Kullanıcının yapacakları

1. Ücretsiz TMDB anahtarı almak ve GitHub'daki gizli alana kendisi girmek.
2. Nuvio'da linki eklemek. Cinemeta yoksa onu da eklemek.
3. Nuvio'da TMDB ayarını açıp dili Türkçe yapmak. Nuvio anahtar isterse aynı TMDB anahtarı girilir.
4. Platform ve seri kartları için hazır metni Koleksiyonlar bölümüne yapıştırmak. Zaten koleksiyonu varsa önce dışa aktarmalı, çünkü yapıştırma eskilerin yerine geçer.

Linkin kök sayfasında bu adımlar ve kopyala düğmeleri bulunur.

## Kabul ölçütleri

- Link Nuvio'ya eklenince hata vermeden tüm satırlar listelenir.
- Seçilen üç platform ve üç türde 100'den sonraki sayfalar açılır, liste sonunda hata çıkmaz.
- Her satırdan rastgele 5 içerik doğru türdedir ve ayrıntı sayfası açılır.
- Link, kartlar ve ayrıntı sayfası kullanıcının kendi Nuvio'sunda denenir. Nuvio'nun telefon kaynağı okundu, televizyon ve Windows sürümleri ayrıca doğrulanmadı.
- Yayın toplamı 1 GB'ın belirgin altındadır (tahmin: 200 MB'tan az).
- TMDB anahtarı yayınlanan dosyalarda ve kayıtlarda aranır, bulunmaz.

## Yapana kalanlar

- Programlama dili ve dosya düzeni (öneri: ek paket gerektirmeyen Node.js).
- TMDB platform, yapımcı ve anahtar kelime numaraları. Tahmin edilmez, TMDB'den adıyla doğrulanır.
- Gecelik çalışma saati.
- Kimlik kayıtlarının depoda nasıl saklanacağı.
- Platform kartlarının görselleri.
