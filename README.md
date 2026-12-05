# (Telif)-Parti

Next.js, TypeScript ve PostgreSQL ile geliştirilen. çok portallı yönetim, güvenli içerik yayınlama ve duyarlı medya yönetimini bir araya getiren full-stack web platformu.

Bu depo, geliştirmesini tamamladığım bir projenin portföy sürümüdür. Telif ve kullanım haklarına saygı göstermek için projenin özgün adını ve logolarını herkese açık olarak paylaşamıyorum. Bu nedenle çalışmayı (Telif)-Parti adıyla, bu sürüm için hazırladığım kurgusal içerik ve çizimlerle yayımlıyorum.

Bu projede ziyaretçi arayüzünden yönetim paneline, veritabanı yetkilendirmesinden medya işleme hattına kadar uçtan uca bir yapı üzerinde çalıştım. Hedefim, teknik bilgisi sınırlı bir ekibin içerikleri kolayca yönetebildiği. erişim sınırlarının yalnız arayüzde değil, sunucuda ve veritabanında da uygulandığı bir sistem oluşturmaktı.

## Özellikler

- Yönetici, moderatör ve yazar için ortak bileşenleri kullanan, portal bazında ayrıştırılmış erişim modeli.

- Haber, gündem, makale ve faaliyetler için zengin metin editörü ve içerik yayın akışı.

- Masaüstü ve mobil için ayrı görseller, kırpma, önizleme ve merkezi medya kütüphanesi.

- İl ve ilçe başkanlıkları, kadro yönetimi, belge kütüphanesi ve fotoğraf/video galerileri.

- Üyelik, gönüllülük ve iletişim formlarında sunucu doğrulaması, veritabanı kaydı ve e-posta bildirim hattı.

- Teknik SEO, güvenlik kontrolleri, üretim derlemesi ve gerçek tarayıcıyla doğrulama.

## Mimari

Proje, npm workspaces ve Turborepo ile yönetilen bir monorepo yapısındadır. Ziyaretçi sitesi ile yönetim uygulaması ayrıdır. Ortak iş kuralları, doğrulama ve veri erişimi paylaşılan paketlerde tutulur. Böylece editör gibi ortak bir bileşendeki geliştirme, ilgili portallara aynı kod üzerinden yansır.

- Arayüz: Next.js App Router, React, TypeScript.

- Veri katmanı: PostgreSQL, Prisma ve PostgreSQL Row-Level Security (RLS).

- Oturum ve istek kontrolü: Redis, sunucu tarafı yetkilendirme ve sınırlı işlem kapasitesi.

- Medya: Sharp ile WebP, FFmpeg/ffprobe ile video işleme ve MP4 dönüşümü.

- Çalıştırma: Docker Compose, Caddy ve TLS yapılandırmaları.

- Doğrulama araçları: Node test runner, Playwright, ESLint, Semgrep ve npm audit.
```
apps/
  web/       Ziyaretçi sitesi
  admin/     Ortak yönetim uygulaması ve portal arayüzleri
packages/
  core/      Ortak şemalar, içerik ve iş kuralları
  auth/      Kimlik, istek ve güvenlik yardımcıları
  db/        Veri erişimi, RLS ve migrationlar
deploy/      Konteyner, kurulum ve doğrulama araçları

```

## Yetkilendirme ve güvenlik

Yetki kontrolünü buton gizlemeye bırakmadım. Doğrulanmış e-posta ve zorunlu TOTP ikinci faktörünün yanında, işlemler sunucuda ve RLS politikalarında denetlenir. Portal bağlamı da kontrol edilir: yönetici hesabının yazar portalına girmesi, o portal üzerinden yönetim yetkisi kullanabilmesi anlamına gelmez.

Gerçek oturumlarla yapılan testlerde, yönetici hesabının yazar portalından başka bir kullanıcının taslağına erişebildiği bir sorun tespit edildi. Sahiplik kontrollerini portal bazında düzenledim ve veritabanı politikalarını ayrı bir migration ile sıkılaştırdım. Ardından yabancı içeriğe erişim, sahte portal bağlamı ve yayın yetkisi senaryolarını regresyon testleriyle doğruladım.

Diğer güvenlik çalışmaları şunları kapsar.

- Giriş ve form isteklerinde hız sınırları. iptal edilmiş oturumların sonraki işlemlerde reddedilmesi.

- Kritik işlemlerde süreli yeniden doğrulama, işlem kayıtları ve içerik sürümleri üzerinden geri alma altyapısı.

- CSRF kontrolleri, CSP ve güvenli başlıklar. Zengin metin içeriğinin sunucuda temizlenmesi.

- Dosya uzantısına ek olarak içerik/format ve boyut doğrulaması. PDF temizleme ve özel dosyalarda erişim kontrolü.

- Sırların, yerel verilerin, veritabanı yedeklerinin ve özel anahtarların Git kapsamından çıkarılması.
Bu yaklaşım tek bir güvenlik aracının sonucuna dayanmaz: statik tarama ile gerçek yetki, oturum ve dosya erişim testleri birlikte kullanılır. Hiçbir tarama, sistemin tüm saldırılara karşı güvenli olduğu garantisini vermez.

## Medya işleme

Medya aktarımını ve eşzamanlı istek davranışını iyileştirdim. Görseller için WebP dönüşümü, kullanım alanına uygun kırpma ve ayrı mobil/masaüstü varyantları oluşturdum. Böylece tek bir büyük görseli her ekran için kullanmak yerine, hedef ekrana uygun medya seçilebiliyor.

Çok fotoğraflı bir haberin tarayıcı testinde dört görselin 503 verdiğini doğruladım. Neden, dahili görsel okuma hattının dört eşzamanlı isteği aşan yükü hemen reddetmesiydi. Sınırsız paralellik açmak yerine, yalnız görsel okuma işlemlerine 4 aktif işlem, en fazla 32 bekleyen istek ve 3 saniyelik bekleme sınırı ekledim. Pahalı yükleme ve ayrıştırma işlemlerinin sınırlarını korudum.

Sonuç olarak Düzeltme sonrasındaki 12 içerik × 2 ekran genişliği kontrolünde kırık görsel görülmedi. Kuyruk sırası, taşma, zaman aşımı ve hata sonrası kapasitenin serbest bırakılması ayrıca test edildi.

Sayfa yüklenme süresi veya Core Web Vitals için karşılaştırmalı canlı ölçüm bulunmadığından, bu depoda yüzdesel hızlanma iddiası verilmez.

## Teknik SEO

SEO bilgisini yalnız sabit anasayfa etiketleriyle sınırlamadım. Sayfa ve içerik bağlamına göre başlık, açıklama ve paylaşım bilgisi üreten bir yapı kullandım.

- Sayfaya ve içeriğe özel title, meta description ve canonical.

- Facebook Open Graph ve Twitter Card paylaşım etiketleri.

- Organization, WebSite ve içerik türüne göre Article/NewsArticle yapılandırılmış verileri.

- Türkçe sayfa dili, favicon, Apple icon ve web manifest bildirimleri.

- robots.txt ve sitemap üretimi. önizleme ortamlarında indekslemeyi kapatan ortam kontrolü.

- Mobil düzen, başlık yapısı, görsel erişilebilirliği ve görünür bağlantılar için kontroller.
Meta keywords kullanılmaz. Bu çalışmalar arama motorlarının içeriği anlaması için teknik bir temel sağlar. sıralama veya organik trafik artışı sonucu olarak sunulmaz. Canlı indeksleme ve Search Console doğrulaması dağıtım sonrasında yapılmalıdır.

## Yönetim paneli ve yayın akışı

Panelde görsel yükleme. Kırpma, önizleme ve mobil/masaüstü seçimiyle desteklenir. Merkezi medya kütüphanesindeki varlıklar yeniden kullanılabilir. galeriye gönderim medya üzerinden yönetilir. Belgeler ve bazı bölümler, içerikleri hazırlanırken ziyaretçilere kapalı tutulabilir.

Yayın akışı portal bazında ayrılır: yazarın içeriği onaya gider. Moderatör kendi içeriğini doğrudan yayınlayabilir ve yazar gönderilerini onaylayabilir. Yönetim portalı genel yönetimi yürütür. Ortak editör, bağlantı/görsel/video ekleme ve tam ekran çalışma gibi araçları aynı altyapıda sunar.

## Önceki doğrulama çalışmaları

1 Kasım 2026 tarihli geliştirme kaydındaki sonuçlar aşağıda yer alıyor.

- 362 otomatik test başarılı, atlanan test yok.

- TypeScript kontrolü ve lint başarılı. Web ve yönetim üretim derlemeleri tamamlandı.

- 58 editör kontrolü ve 58 XSS temizleme/yeniden ayrıştırma girdisi sınandı.

- Gerçek TLS, veritabanı, CSRF ve TOTP ile 9 uçtan uca senaryo geçti.

- Üyelik, gönüllülük ve iletişim formları veritabanı ve yerel test SMTP’siyle doğrulandı. sentetik kayıtlar temizlendi.

- 12 içerik için 24 masaüstü/mobil detay kontrolünde kırık görsel ve yatay taşma bulunmadı.

- Semgrep: 330 hedef, 81 kural, 0 bulgu. npm audit: 0 bildirilen bağımlılık açığı.
Bu sonuçlar 1 Kasım 2026 tarihli yerel geliştirme kaydına aittir. Demo kopyası için TypeScript kontrolü ve üç ziyaretçi sayfasının yerel erişim kontrolü yapıldı. Genişletilmiş güvenlik ESLint taramasındaki heuristik uyarıların tamamı için bağımsız manuel onay verilmiş değildir. Testler ve ayrıntılı çalışma raporları bu GitHub kopyasına dahil edilmemiştir. Bu nedenle burada npm test tek başına yeniden üretilebilir bir doğrulama sunmaz.

## Yerel kurulum

Proje Node.js 24 ve npm 11 sürüm ailesini hedefler. kesin alt sürüm sınırları package.json içindedir.

```bash
npm ci
npm run db:generate
npm run typecheck
npm run lint
npm run build
```

Çalıştırma için .env.example üzerinden ortam değişkenlerinin hazırlanması, PostgreSQL/Redis ve ilgili servislerin kurulması gerekir. Yönetim girişi için veritabanı kurulumu, yönetici daveti, e-posta doğrulaması ve ikinci faktör akışı tamamlanmalıdır. Yalnız depoyu klonlamak, çalışan bir yönetim hesabı veya üretim içeriği oluşturmaz.

Gerçek SMTP teslimatı, sosyal medya API izinleri, Cloudflare/WAF/Access, DNS ve VDS dış ağ doğrulamaları ayrı canlı kurulum adımlarıdır. Kaynak koduna ek olarak veritabanı ve özel medya/PDF depoları da kontrollü biçimde taşınmalıdır. Yerel Mailpit testi, üretimde e-posta teslimatı veya hesap sahipliği doğrulamasının yerine geçmez.

## Lisans

Copyright © 2026 Enes22-dev. Bu projeye ait kaynak kodu ve belgeler [MIT Lisansı](LICENSE) kapsamında yayımlanır. Harita verisinin kaynağı ve kullanım koşulları [harita lisans kaydında](apps/web/src/data/map-sources/license.json) belirtilir. Üçüncü taraf bağımlılıkların kendi lisansları geçerlidir.
