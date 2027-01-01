# Nuvio Katalog Eklentisi: Yapım Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nuvio'ya tek linkle eklenen, her gece kendini yenileyen film ve dizi satırları.

**Architecture:** Bir Node.js programı TMDB'den listeleri çeker ve `site/` klasörüne durağan JSON dosyaları yazar. GitHub Actions bunu her gece çalıştırır, GitHub Pages yayınlar. Önceki gecenin verisi (kimlik kayıtları ve korunan satırlar) yayındaki siteden geri okunur, depoya yalnızca küçük `durum.json` yazılır.

**Tech Stack:** Node.js 22+ (yerelde 26), `node:test`, ek paket yok. GitHub Actions ve Pages.

**Spec:** [TASARIM.md](TASARIM.md)

## Global Constraints

- Çalışma kökü bu dosyanın bulunduğu klasördür, bütün yollar buna göredir. Depo herkese açık olacağı için hiçbir dosyaya kişisel ad veya bilgisayar yolu yazılmaz. Perde/NuvioMobile dosyalarına dokunulmaz.
- Sıfır bağımlılık: `package.json` içinde `dependencies` ve `devDependencies` olmaz.
- Sayfa boyu 100. Her liste `{"metas":[]}` dönen bir sayfayla biter.
- `type` yalnızca `movie` veya `series`. Her katalogda `extra: [{"name":"skip"}]`.
- Satır kimlikleri kalıcıdır, yayından sonra değişmez. Platform: `netflix`. Tür: `tur-korku`. Seri: `seri-filmler`.
- Manifest kimliği `nuvio.katalog.tr`. Koleksiyonlardaki `addonId` aynı değerdir.
- `imdbRating` hiçbir dosyaya yazılmaz. IMDb verisi yayımlanmaz.
- `include_adult=false`, ayrıca `adult: true` gelen öğe atılır.
- TMDB isteği saniyede en çok 35.
- TMDB anahtarı yalnızca `TMDB_KEY` ortam değişkeninden okunur. Koda, hata metnine, kayda ve `site/` içine yazılmaz. Kullanıcıdan sohbette istenmez.
- Gösterilecek cümle aynen: "This product uses the TMDB API but is not endorsed or certified by TMDB." Yanında: "Platform verisi: JustWatch".
- Commit'lerde kullanıcının gerçek e-postası görünmez, GitHub'ın `noreply` adresi kullanılır.
- Görev 9'daki yayına alma adımları kullanıcının açık onayı olmadan yapılmaz.

## Review Focus

1. TMDB gece yarısı kısmen bozulur (200 döner ama liste boştur): eski satır korunmalı. Görev 6.
2. Popülerlik sayfalar çekilirken değişir, aynı film iki sayfada gelir: listede bir kez olmalı. Görev 3.
3. Önceki yayın okunamaz: "ilk kurulum" sanılıp koruma atlanmamalı, iş durmalı. Görev 6.
4. Liste tam 100 veya 200 öğeyle biter: son istek 404 değil boş sayfa almalı. Görev 5.
5. TMDB adı Türkçe yoksa özgün dilde (ör. Japonca) döner: İngilizce ad gösterilmeli. Görev 3.

## Dosyalar

| Dosya | Sorumluluk |
|---|---|
| `ayar/platformlar.mjs`, `ayar/turler.mjs` | Satırların tanımı, elle düzenlenen tek yer |
| `ayar/numaralar.json` | TMDB'den adıyla doğrulanmış numaralar |
| `src/tmdb.mjs` | İstek, hız sınırı, yeniden deneme |
| `src/satirlar.mjs` | Ayarlardan sıralı satır listesi ve sorgular |
| `src/cek.mjs` | Bir satırın içeriğini toplama |
| `src/kimlik.mjs` | `tt` / `tmdb:` kimliği ve kayıtları |
| `src/seriler.mjs` | Seri Filmler satırı |
| `src/yayin.mjs` | Manifest ve sayfa dosyaları |
| `src/koruma.mjs` | Önceki yayını okuma, küçülme koruması |
| `src/koleksiyon.mjs`, `src/sayfa.mjs` | Platform kutuları metni, kurulum sayfası |
| `src/uret.mjs` | Hepsini sırayla çalıştıran giriş |
| `araclar/numara-bul.mjs`, `araclar/denetle.mjs` | Numara doğrulama, yayın denetimi |
| `.github/workflows/gece.yml` | Gecelik iş |

Ortak tipler (bütün görevlerde aynı):

```js
// Satir: { id, ad, type: "movie"|"series", grup: "platform"|"seri"|"tur", yerli: boolean, enCok: number|null, sorgular: Sorgu[], yedekSorgular: Sorgu[] }
// Sorgu: discover parametreleri, ör. { with_genres: "27", "vote_count.gte": 10 }
// Oge:   { tmdb: number, type, ad, afis, arka, konu, yil, turler: string[], pop: number }
// Meta:  { id, type, name, poster, background?, description?, releaseInfo?, genres? }
```

---

### Task 1: Proje ve TMDB istemcisi

**Files:** Create `package.json`, `.gitignore`, `src/tmdb.mjs`. Test: `test/tmdb.test.mjs`

**Interfaces:**
- Produces: `tmdbIstemcisi({ anahtar, getir = fetch, bekle = ms => Promise, saniyede = 35 }) -> { al(yol, parametreler = {}) -> Promise<object|null> }`. 404 için `null` döner, diğer kalıcı hatalarda `Error` atar.

- [ ] **Step 1: Depoyu hazırla.** `git init -b main`. Depoya özel `user.name` ve `user.email` ayarla: `gh api user` çıktısındaki `login` ve `{id}+{login}@users.noreply.github.com`. Genel git ayarına dokunma.
- [ ] **Step 2: `package.json`** (`"type":"module"`, `"private":true`, `"engines":{"node":">=22"}`, betikler: `test` = `node --test`, `uret` = `node --env-file-if-exists=.env src/uret.mjs`) ve `.gitignore` (`site/`, `.env`, `onbellek/`).
- [ ] **Step 3: Başarısız testleri yaz** (sahte `getir` ile):

```js
test("429 gelince Retry-After kadar bekleyip yeniden dener", ...)  // yanıtlar 429 (Retry-After: 2), 200; beklemeler 2000 içerir, sonuç döner
test("5xx en çok 5 kez denenir, sonra hata atar", ...)             // getir 5 kez çağrılır
test("404 null döner", ...)
test("401 yeniden denenmez ve açık mesaj verir", ...)             // çağrı 1, /TMDB anahtarı geçersiz/
test("ağ kopması yeniden denenir", ...)                          // getir önce TypeError atar, sonra 200
test("hata metninde anahtar geçmez", ...)                         // !err.message.includes("gizli123") ve !String(err.cause ?? "").includes("gizli123")
test("32 haneli anahtar api_key, diğerleri Bearer olarak gider", ...)
test("saniyede 35 isteği aşmaz", ...)                             // 71 istek, sahte saatle en az 2 pencere beklemesi
```

- [ ] **Step 4:** `npm test` → FAIL (modül yok).
- [ ] **Step 5: `src/tmdb.mjs` dosyasını yaz.** Kök `https://api.themoviedb.org/3`, istek zaman aşımı 20 sn, yeniden denemeler 1, 2, 4, 8 sn arayla.
- [ ] **Step 6:** `npm test` → PASS.
- [ ] **Step 7:** Commit: `TMDB istemcisi`. `TASARIM.md` ve `PLAN.md` de eklenir.

### Task 2: Satır tanımları ve doğrulanmış numaralar

**Files:** Create `ayar/platformlar.mjs`, `ayar/turler.mjs`, `ayar/numaralar.json`, `araclar/numara-bul.mjs`, `src/satirlar.mjs`. Test: `test/satirlar.test.mjs`

**Interfaces:**
- Consumes: `tmdbIstemcisi`
- Produces: `satirlariKur(platformlar, turler, numaralar, bugun: "YYYY-MM-DD") -> Satir[]`; `numaralar = { saglayici: {id: {TR?:number, US?:number}}, ag: {id:number[]}, sirket: {id:number[]}, kelime: {"english name": number}, logo: {id: "/yol.png"} }`

- [ ] **Step 1: `ayar/platformlar.mjs`**, bu sırayla `{ id, ad, yerli, bolgeler }`:

| id | ad | yerli | bolgeler |
|---|---|---|---|
| netflix | Netflix | hayır | TR |
| prime | Amazon Prime Video | hayır | TR |
| disney | Disney+ | hayır | TR |
| hbomax | HBO MAX | hayır | TR |
| appletv | Apple TV+ | hayır | TR, boşsa US |
| hulu | Hulu | hayır | US |
| paramount | Paramount+ | hayır | US |
| peacock | Peacock | hayır | US |
| mubi | Mubi | hayır | TR |
| tabii | Tabii | evet | TR + kendi yapımları |
| exxen | Exxen | evet | TR + kendi yapımları |
| gain | GAIN | evet | TR + kendi yapımları |
| puhutv | Puhutv | evet | TR |
| tvplus | TV+ | evet | TR |

- [ ] **Step 2: `ayar/turler.mjs`**, bu sırayla. Sayılar TMDB tür numarasıdır, tırnaklılar anahtar kelimedir. "+" ikisi birden, "," herhangi biri, "−" hariç demektir.

| id | ad | film | dizi |
|---|---|---|---|
| tur-aksiyon | Aksiyon | 28 | 10759 − MACERA |
| tur-animasyon | Animasyon | 16 | 16 |
| tur-belgesel | Belgesel | 99 | 99 |
| tur-bilim-kurgu | Bilim Kurgu | 878 | 10765 + BILIM |
| tur-biyografi | Biyografi | "biography" | "biography" |
| tur-gizem | Dedektif/Gizem | 9648 | 9648 |
| tur-drama | Drama | 18 | 18 |
| tur-epik | Epik/Destansı | "sword and sandal", "historical epic", "sword and sorcery", "ancient rome", "roman empire", "ancient greece", "ancient world", "gladiator", "crusade" | aynısı |
| tur-erotik | Erotik | "erotic movie", "erotic thriller", "eroticism" | "erotic thriller", "eroticism" |
| tur-fantastik | Fantastik | 14 | 10765 + FANTASTIK |
| tur-genclik | Gençlik | "coming of age", "teen movie", "high school" | "coming of age", "teen drama", "high school" |
| tur-gerilim | Gerilim | 53 | "thriller", "suspense", "psychological thriller" |
| tur-kara-film | Kara Film | "film noir", "neo-noir" | aynısı |
| tur-komedi | Komedi | 35 | 35 |
| tur-korku | Korku | 27 | "horror", "supernatural horror", "slasher" |
| tur-macera | Macera | 12 | 10759 + MACERA |
| tur-muzikal | Müzikal | "musical" | "musical" |
| tur-suc | Polisiye/Suç | 80 | 80 |
| tur-psikolojik | Psikolojik | "psychological thriller", "psychological drama", "psychological horror" | aynısı |
| tur-romantik | Romantik | 10749 | "romance", "love", "romantic comedy" |
| tur-savas | Savaş | 10752 | 10768 + SAVAS |
| tur-spor | Spor | "sports" | "sports" |
| tur-tarihi | Tarihi/Dönemsel | 36 | "historical drama", "period drama", "costume drama" |
| tur-vahsi-bati | Vahşi Batı | 37 | 37 |
| tur-yerli | Yerli/Bölgesel | `with_origin_country=TR` | `with_origin_country=TR` |
| tur-zombi | Zombi/Kıyamet Sonrası | "zombie", "post-apocalyptic future", "zombie apocalypse" | aynısı |

Kelime kümeleri: MACERA = "adventure", "treasure hunt", "quest", "expedition", "survival", "pirate". BILIM = "space", "alien", "time travel", "robot", "dystopia", "artificial intelligence (a.i.)", "spacecraft", "cyberpunk", "superhero", "parallel universe". FANTASTIK = "magic", "dragon", "witch", "vampire", "mythology", "supernatural", "high fantasy", "sword and sorcery", "fairy tale", "demon". SAVAS = "war", "world war i", "world war ii", "military", "soldier", "army".

- [ ] **Step 3: Başarısız testleri yaz:**

```js
test("81 satır var: 28 platform, 1 seri, 52 tür", ...)
test("sıra: netflix film, netflix dizi, prime film ... seri-filmler, tur-aksiyon film, tur-aksiyon dizi ... tur-zombi dizi", ...)
test("id+type çiftleri benzersiz, id'ler /^[a-z0-9-]+$/", ...)
test("platform sorgusu kiralık ve satılık içermez", ...)      // with_watch_monetization_types === "flatrate|free|ads", watch_region doğru
test("hulu yalnız US ile sorgulanır", ...)
test("appletv: sorgular TR, yedekSorgular US", ...)
test("exxen dizi: sağlayıcı ve with_networks ayrı sorgular", ...)
test("numarası olmayan platform yine satır olarak durur, sorgusu boştur", ...) // gain
test("aksiyon dizi MACERA kelimelerini without_keywords ile dışlar", ...)
test("türlerde vote_count.gte 10, tur-yerli'de 1, enCok 5000; platformlarda enCok null", ...)
test("gelecek tarihli yapım türlere girmez", ...)             // primary_release_date.lte / first_air_date.lte === bugun
test("numaralar.json'da bulunmayan kelime adıyla hata verir", ...)
```

- [ ] **Step 4:** `npm test` → FAIL.
- [ ] **Step 5: `src/satirlar.mjs` dosyasını yaz.** "Herhangi biri" `|`, kendi yapımları dizide `with_networks`, filmde `with_companies`.
- [ ] **Step 6: `araclar/numara-bul.mjs` dosyasını yaz.** Yayımcı listesi: `/watch/providers/movie` ve `/watch/providers/tv` (`watch_region` TR ve US). Kelimeler: `/search/keyword`, yalnızca adı birebir aynı olan. Şirketler: `/search/company`. Ağlar: `https://files.tmdb.org/p/exports/tv_network_ids_{AA_GG_YYYY}.json.gz` (anahtar istemez, bulunmazsa bir önceki gün). Birebir kelimeleri `numaralar.json` dosyasına yazar. Yayımcı, ağ ve şirket adaylarını ad, numara ve ilk 5 yapımla ekrana döker, kendisi seçmez.
- [ ] **Step 7: Kullanıcının anahtarı.** Kullanıcı ücretsiz TMDB "API Key" değerini `nuvio-eklenti/.env` dosyasına `TMDB_KEY=...` biçiminde kendisi yazar. Dosyanın varlığı yeterlidir, içeriği okunmaz ve ekrana basılmaz.
- [ ] **Step 8:** `node --env-file=.env araclar/numara-bul.mjs` çalıştır. Adayları örnek yapımlarına bakarak seç ve `numaralar.json` dosyasına yaz. Apple için mağaza (kiralama/satış) değil abonelik seçilir. Birebir bulunamayan kelime ayardan çıkarılır. Satırın en az bir kelimesi kalmalıdır, kalmıyorsa aramadaki en yakın kelime kullanılır ve kullanıcıya bildirilir.
- [ ] **Step 9:** `npm test` → PASS. Commit: `Satır tanımları ve numaralar`.

### Task 3: Satır içeriğini toplama

**Files:** Create `src/cek.mjs`. Test: `test/cek.test.mjs`

**Interfaces:**
- Consumes: `tmdb.al`, `Satir`
- Produces: `satiriCek(tmdb, satir, turAdlari: Map<number,string>) -> Promise<Oge[]>` (popülerliğe göre azalan); `ogeyeCevir(tr, en, type, turAdlari) -> Oge|null`; `turAdlariniAl(tmdb, type) -> Promise<Map>`

- [ ] **Step 1: Başarısız testleri yaz:**

```js
test("aynı içerik iki sayfada gelirse bir kez yer alır", ...)
test("birden çok sorgu birleşir ve pop'a göre sıralanır", ...)
test("sorgular boş dönerse yedekSorgular denenir, doluysa denenmez", ...)
test("enCok aşılmaz ve gereksiz sayfa istenmez", ...)           // enCok 40 → 2 sayfa
test("500 sayfayı aşan sorgu yıllara bölünür, içerik kaybolmaz", ...) // total_pages 700 → tarih aralıklı istekler
test("afişsiz ve adult öğe atılır", ...)
test("Türkçe ad yoksa İngilizce ad kullanılır", ...)            // tr.title===original_title "千と千尋", original_language "ja" → "Spirited Away"
test("Türk yapımında özgün ad korunur", ...)
test("Türkçe konu yoksa İngilizce konu kullanılır", ...)
test("İngilizce sayfa yalnızca gerekince istenir", ...)         // tüm öğeler tam Türkçe ise en-US isteği 0
test("sorgusuz satır boş dizi döner", ...)
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: `src/cek.mjs` dosyasını yaz.** `/discover/movie` veya `/discover/tv`, `language=tr-TR`, `sort_by=popularity.desc`. Bir sayfada konu boşsa veya ad özgün dilde kalmışsa (özgün dil `tr` ve `en` değilken) aynı sayfa `en-US` ile de alınır ve numarayla eşlenir. Afiş `https://image.tmdb.org/t/p/w342`, arka plan `w1280`. Konu en çok 400 karakter.
- [ ] **Step 4:** `npm test` → PASS. Commit: `Satır içeriği`.

### Task 4: Kimlikler ve Seri Filmler

**Files:** Create `src/kimlik.mjs`, `src/seriler.mjs`. Test: `test/kimlik.test.mjs`, `test/seriler.test.mjs`

**Interfaces:**
- Consumes: `tmdb.al`, `Oge`, `ogeyeCevir`
- Produces: `kimlikDefteri({ tmdb, getir, eski = {}, bugun }) -> { coz(ogeler, {yerli}) -> Promise<Map<"movie:603", "tt0133093"|"tmdb:603">>, seri(tmdbId) -> number|null, disaAktar() -> object }`; `serileriCek({ tmdb, defter, filmler: Oge[], turAdlari, bugun, enCokSeri = 500 }) -> Promise<Oge[]>`
- Kayıt biçimi: `{ "movie:603": { i: "tt0133093"|null, s: 2344|null, c: true|false|undefined, g: "2027-01-01" } }` (`s` seri, `c` Cinemeta'da var mı, `g` sorulduğu gün)

- [ ] **Step 1: Başarısız testleri yaz:**

```js
test("film /movie/{id} ile sorulur: imdb_id ve seri tek istekte gelir", ...)
test("dizi /tv/{id}/external_ids ile sorulur", ...)
test("tt yoksa tmdb:{id} döner", ...)
test("kayıttaki taze kimlik yeniden sorulmaz", ...)
test("tt'si boş kayıt 30 gün, dolu kayıt 90 gün sonra yeniden sorulur", ...)
test("yerli içerik Cinemeta'da yoksa tmdb: olur", ...)           // 404 veya {"meta":{}} / {} → c:false
test("Cinemeta'ya ulaşılamazsa tt korunur ve sonuç kaydedilmez", ...)
test("silinmiş film (null) işi durdurmaz, tmdb: döner", ...)
test("seri filmleri yan yana ve çıkış tarihine göre", ...)
test("seriler en popüler filmine göre sıralanır, en çok 500 seri", ...)
test("çıkmış filmi 2'den az olan seri girmez", ...)
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: İki dosyayı yaz.** Cinemeta adresi `https://v3-cinemeta.strem.io/meta/{movie|series}/{tt}.json`, aynı anda en çok 10 istek. Seri adayları: o gece toplanan bütün filmlerin `seri()` değerleri. İçerik `/collection/{id}` (`tr-TR`) ile alınır, sıra seriler arasında popülerliğe göre, seri içinde tarihe göredir. Bu satır yeniden sıralanmaz.
- [ ] **Step 4:** `npm test` → PASS. Commit: `Kimlikler ve seri filmler`.

### Task 5: Yayın dosyaları

**Files:** Create `src/yayin.mjs`. Test: `test/yayin.test.mjs`

**Interfaces:**
- Consumes: `Satir`, `Oge`, kimlik `Map`
- Produces: `metaYap(oge, id) -> Meta`; `manifestYap(satirlar) -> object`; `satirYaz(kok, satir, metas) -> Promise<void>`

- [ ] **Step 1: Başarısız testleri yaz** (geçici klasöre yazar):

```js
test("250 öğe: netflix.json 100, skip=100.json 100, skip=200.json 50, skip=250.json boş", ...)
test("tam 200 öğe: skip=200.json boş sayfadır", ...)
test("boş satır: ana dosya {\"metas\":[]} olur", ...)
test("manifest 81 katalogu sırayla içerir, boş satır da durur", ...)
test("manifest: id nuvio.katalog.tr, resources [\"catalog\"], types [movie, series], idPrefixes [tt, tmdb:]", ...)
test("her katalogda extra [{name:'skip'}] vardır", ...)
test("metada imdbRating yoktur, boş alan yazılmaz", ...)
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: `src/yayin.mjs` dosyasını yaz.** Yollar: `catalog/{type}/{id}.json` ve `catalog/{type}/{id}/skip={n}.json`. Manifest `name` "Film ve Dizi Kataloğu", `version` "1.0.0", `description` içinde TMDB cümlesi ve JustWatch notu.
- [ ] **Step 4:** `npm test` → PASS. Commit: `Yayın dosyaları`.

### Task 6: Güvenlik ağı ve ana program

**Files:** Create `src/koruma.mjs`, `src/uret.mjs`, `durum.json` (`{"yayinlandi":false,"satirlar":{}}`). Test: `test/koruma.test.mjs`, `test/uret.test.mjs`

**Interfaces:**
- Produces: `kararVer(yeniSayi, eski: {sayi, kucukGece}|undefined) -> { koru: boolean, kayit: {sayi, kucukGece} }`; `oncekiYayin({ kok, yayinlandi, getir }) -> { kimlikler(), satir(type, id) -> Promise<Meta[]> }`; `uret({ tmdb, getir, cikti, durum, siteKoku, bugun }) -> Promise<{ durum, rapor: string }>`

- [ ] **Step 1: Başarısız testleri yaz:**

```js
test("100 → 49 korunur, 100 → 50 kabul edilir", ...)
test("üç gece üst üste küçük kalırsa üçüncü gece kabul edilir", ...) // kucukGece 0→1 koru, 1→2 koru, 2→ kabul, sayi yeni, kucukGece 0
test("arada düzelirse sayaç sıfırlanır", ...)
test("bir satır 200 ile boş dönerse eski içeriği yayınlanır", ...)
test("yayinlandi true iken site okunamazsa iş hata verir", ...)   // 404 ve ağ hatası, ikisi de
test("yayinlandi false iken önceki yayın aranmaz", ...)
test("bir satırın isteği kalıcı hata verirse uret reddeder", ...)
test("bütün satırlar boşsa uret reddeder", ...)
test("20'den az içerikli satır raporda UYARI olarak geçer", ...)
test("çıktıda anahtar yoktur", ...)                            // cikti içindeki her dosya taranır
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: İki dosyayı yaz.** `uret` sırası: türler, satırlar, seri, kimlikler, koruma, yayın, koleksiyon ve sayfa (Görev 7 eklenince), anahtar taraması. Kimlik kayıtları `site/durum/kimlikler.json` olarak yayınlanır ve ertesi gece oradan okunur. Komut olarak çalışınca `SITE_KOKU` ortam değişkenini kullanır, yeni durumu `durum.json` dosyasına, raporu ekrana ve varsa `GITHUB_STEP_SUMMARY` dosyasına yazar. `TMDB_KEY` yoksa açık mesajla çıkar.
- [ ] **Step 4:** `npm test` → PASS. Commit: `Güvenlik ağı ve ana program`.

### Task 7: Platform kutuları ve kurulum sayfası

**Files:** Create `src/koleksiyon.mjs`, `src/sayfa.mjs`. Modify `src/uret.mjs`. Test: `test/koleksiyon.test.mjs`, `test/sayfa.test.mjs`

**Interfaces:**
- Produces: `koleksiyonlariYap(platformlar, numaralar) -> Collection[]`; `sayfaYap({ koleksiyonJson, guncelleme }) -> string`

- [ ] **Step 1: Başarısız testleri yaz:**

```js
test("dört koleksiyon, sırayla: Yabancı Platformlar Film, Yabancı Platformlar Dizi, Yerli Platformlar Film, Yerli Platformlar Dizi", ...)
test("kimlik ve başlıklar boş değil ve benzersiz", ...)
test("her kutunun tek kaynağı manifestteki bir kataloga bağlıdır", ...)
test("sayfa TMDB cümlesini ve JustWatch notunu aynen içerir", ...)
test("koleksiyon metni sayfada HTML'den kaçırılmıştır", ...)
test("sayfa manifest adresini kendi konumundan hesaplar", ...)   // new URL("manifest.json", location.href)
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: `src/koleksiyon.mjs`.** Nuvio'nun beklediği biçim:

```js
{ id: "yabanci-film", title: "Yabancı Platformlar Film", pinToTop: true, viewMode: "TABBED_GRID", showAllTab: false,
  folders: [{ id: "yabanci-film-netflix", title: "Netflix", coverImageUrl, tileShape: "square", hideTitle: false,
    sources: [{ provider: "addon", addonId: "nuvio.katalog.tr", type: "movie", catalogId: "netflix" }] }] }
```

`coverImageUrl` = `https://image.tmdb.org/t/p/w500` + `numaralar.logo[id]`. Logo yoksa alan yazılmaz, kutuda ad görünür.
- [ ] **Step 4: `src/sayfa.mjs`.** Türkçe tek sayfa, dış dosya yok, telefonda okunur: 1) linki kopyala ve Nuvio Eklentiler'e yapıştır, 2) Cinemeta ekle, 3) TMDB ayarını aç ve dili Türkçe yap, 4) kutu metnini kopyala ve Koleksiyonlar'a yapıştır. 4. adımın üstünde uyarı: "Bu işlem mevcut koleksiyonlarının yerine geçer. Varsa önce dışa aktar." Altta son güncelleme ve kaynak notları.
- [ ] **Step 5:** `uret` bu ikisini `site/koleksiyonlar.json` ve `site/index.html` olarak yazar. `npm test` → PASS. Commit: `Kutular ve kurulum sayfası`.

### Task 8: Gerçek veriyle yerel deneme

**Files:** Create `araclar/denetle.mjs`. Test: `test/denetle.test.mjs`

**Interfaces:**
- Produces: `denetle({ kok, getir }) -> Promise<{ hatalar: string[], uyarilar: string[] }>`. `kok` adres ya da yerel klasör olabilir. Komut: `node araclar/denetle.mjs <kok>`, hata varsa çıkış kodu 1.

- [ ] **Step 1: Başarısız testleri yaz:** eksik katalog dosyası, yanlış türde öğe, 404 dönen son sayfa ve `imdbRating` içeren öğe birer hata olmalı. 20'den kısa satır uyarı olmalı. Her satırdan rastgele 5 `tt` kimliği Cinemeta'da aranır, bulunmayan uyarı olmalı.
- [ ] **Step 2:** Yaz, `npm test` → PASS.
- [ ] **Step 3:** `npm run uret` (arka planda, ilk sefer uzun sürer) → çıkış kodu 0.
- [ ] **Step 4:** `node araclar/denetle.mjs site` → hata 0. `site/` 1 GB'ın belirgin altında, hedef 200 MB'tan az.
- [ ] **Step 5: Elle doğruluk kontrolü.** Her satırın ilk 10 adı okunur: yanlış platform, alakasız tür, Türkçe olmayan ad. Özellikle Apple, Tabii, Exxen, GAIN, Erotik ve dizilerde Aksiyon/Macera ayrımı. Yanlış satırın numarası ya da kelimesi ayarda düzeltilir, adımlar yinelenir.
- [ ] **Step 6:** Commit: `Yayın denetimi`. Kullanıcıya satır adları ve sayılarından oluşan kısa tablo gösterilir.

### Task 9: Yayına alma

**Files:** Create `.github/workflows/gece.yml`, `README.md`

- [ ] **Step 1: `gece.yml` dosyasını yaz.** Tetik: `schedule` `37 0 * * *` (Türkiye 03:37) ve `workflow_dispatch`. Eşzamanlılık grubu `gece`, yarıda kesme yok, süre sınırı 180 dk. İzinler: `contents: write`, `pages: write`, `id-token: write`. Sıra: checkout, Node 24, `npm test`, `configure-pages`, `npm run uret` (`TMDB_KEY` gizli alandan yalnızca bu adıma, `SITE_KOKU` = `configure-pages` çıktısındaki `base_url`), `node araclar/denetle.mjs site`, Pages'e yükle, yayınla, **yayın başarılıysa** `durum.json` içinde `yayinlandi: true` ve tarih ile commit ve push. Kullanılan hazır eylemlerin güncel sürümleri yazmadan önce kendi depolarından kontrol edilir ve commit numarasıyla sabitlenir.
- [ ] **Step 2: `README.md`:** ne olduğu, kurulum adımları, TMDB cümlesi, JustWatch notu.
- [ ] **Step 3: Gizlilik taraması.** `git log --format=%ae%n%ce | sort -u` yalnızca `noreply` adresleri göstermeli. Anahtar hiçbir commit'te bulunmamalı, `.env` izlenmemeli.
- [ ] **Step 4: ONAY.** Kullanıcıya sorulur: `nuvio-katalog` adlı herkese açık depo açılsın ve dosyalar yüklensin mi? Evet gelmeden ilerlenmez.
- [ ] **Step 5:** `gh repo create nuvio-katalog --public --source . --push`. Pages kaynağı "GitHub Actions" yapılır.
- [ ] **Step 6:** Kullanıcı depo sayfasında Settings → Secrets and variables → Actions altında `TMDB_KEY` gizli alanını kendisi doldurur.
- [ ] **Step 7:** İş elle bir kez başlatılır, başarıyla bitmeli. Ardından `node araclar/denetle.mjs https://{kullanici}.github.io/nuvio-katalog` → hata 0.
- [ ] **Step 8:** İş ikinci kez başlatılır: kimlik kayıtları siteden okunmalı, süre belirgin kısalmalı, `durum.json` commit'i görünmeli.

### Task 10: Kullanıcının Nuvio'sunda kabul

- [ ] **Step 1:** Kullanıcı linki kendisi ekler. Nuvio'ya veya hesabına bizim tarafımızdan hiçbir şey yazılmaz.
- [ ] **Step 2:** Birlikte bakılır: satırlar geliyor ve sırası doğru; Netflix, Prime, Disney+ ile Aksiyon, Korku, Komedi 100'den sonra devam ediyor; liste sonunda hata yok.
- [ ] **Step 3:** Ayrıntı sayfası: bir yabancı film, bir yabancı dizi, bir Türk dizisi ve `tmdb:` kimlikli bir içerik açılır. IMDb puanı, yönetmen, oyuncular, Türkçe konu, fragman, bölümler ve benzerler kontrol edilir.
- [ ] **Step 4:** Kutu metni yapıştırılır, bir yabancı ve bir yerli kutu açılır.
- [ ] **Step 5:** Bulunan sorunlar düzeltilir. Ertesi gün gecelik işin kendiliğinden çalıştığı kontrol edilir.
