> **Güvenlik birinci önceliktir. Kodlarımızda bilinen bir güvenlik zafiyeti bırakılmayacak; her değişiklik riskine uygun kontrollerle doğrulanacaktır. Kontrol edilmemiş alanlar güvenli ilan edilmez.**

# Deneme Parti — ortak yapay zekâ çalışma kuralları

- Her görevden önce `dokumanlar/` içindeki numaralı MD’leri sayısal sırayla belirle; en son tamamlanmış kaydı ve varsa aktif kaydı oku.
- İlk katılımda [00](dokumanlar/00-REFERANS-ANALIZI.md), [01](dokumanlar/01-AKIS-ANALIZI.md), [02](dokumanlar/02-GUVENLIK-UYARLAMASI.md) ve [03](dokumanlar/03-CALISMA-DUZENI-VE-DEVIR.md) belgelerini tam oku. Güncel kapsam [04](dokumanlar/04-ESNEK-PANEL-VE-SOSYAL-MEDYA.md), ek güvenlik ölçütleri [05](dokumanlar/05-MDN-OWASP-VE-YAYIN-KRITERLERI.md) içindedir. Sonraki görevlerde 02, 05 ve en son kaydın işaret ettiği kararlar geçerlidir.
- Her çalışmayı `dokumanlar/` içinde bir sonraki boş numarayla `NN-KONU.md` dosyasına aktar. Mevcut kayıtları ezme; bitmiş kararları sessizce değiştirme. Yeni kararın hangi eski kararı değiştirdiğini belirt.
- Bu dosya sabit giriş talimatıdır; kronolojik numara almaz. Diğer yeni çalışma/analiz/devir MD’leri numaralıdır.
- Her proje MD’sinin ilk satırı yukarıdaki güvenlik uyarısıdır.
- 03’teki şablonu kullan: görev, okunan belgeler, kararlar, değişen dosyalar, güvenlik, doğrulama, açık işler ve sonraki adım.
- Kullanıcı talimatı eski belge önerisinden önce gelir. Ürün önerisi kullanıcı onayı sayılmaz; kapsam, marka ve siyasi içerik uydurulmaz.
- **Cloudflare Turnstile ekleme.** Yerine başka CAPTCHA’yı kendiliğinden seçme. Gereksiz hesap/kimlik/SMS/ödeme sistemi kurma.
- Güvenlik kontrolü risk ve gerçek saldırı yüzeyiyle gerekçelendirilir. Yetkilendirme ve doğrulama sunucuda uygulanır; bilinen açık ertelenmez.
- Uygulanmayan kontrolü uygulanmış, çalıştırılmayan testi geçmiş gösterme. Kod yoksa bunu açıkça belirt; güvenlik garantisi verme.
- Sırları ve gerçek başvuru/kişisel verilerini kod, log veya devir MD’sine koyma.
- Başka yapay zekânın aktif kaydını/dosyalarını izinsiz düzenleme. Ayrı kopyalar kullanıcı/koordinatör üzerinden senkronize edilir.
- Kaynak Obsidian notlarına erişim zorunlu değildir; proje uyarlaması 02’dedir. Bunları yeniden topluca kopyalama.
- Kullanıcıyla tasarlama süreci korunur; sonraki kayıt için konu ve sıra son tamamlanmış belgeden alınır.
- Görünür içerik ve düzen panelden yönetilecek; keyfî JavaScript/SQL veya güvenlik ayarı içerik alanı değildir. Yönetici hesabı doğrulanmış e-posta ve zorunlu 2FA olmadan panele erişemez.
- Haber ve gündem ayrı yönetilir. Kullanıcının verdiği Instagram hesabı @denemeparti; paylaşımlar resmî API ile site kartlarına aktarılacak. API erişimi henüz sağlanmadı.
- Tam puan hedefi, tarayıcı başlıkları kadar gerçek yetki/oturum testleriyle doğrulanır. Test veya hesap bağlantısı yapılmış gibi raporlama.
- Güncel kadro/harita ve sürekli sosyal alan kararı [06](dokumanlar/06-deneme-kadro-VE-TESKILAT-HARITASI.md) içindedir. Cem sitesi yalnızca bilgi kaynağıdır; tasarımı kopyalanmaz.
- Deneme Kadro altında MYK ve İl Başkanlıkları bulunacak. İl listesi solda, gerçek il sınırlarına sahip harita sağında; yeşil onaylı başkanlık var, kırmızı doğrulanmış yok. Liste/harita aynı veriden beslenir. Aktif ve yayımlanmış il seçimi ilgili `il.denemeparti.example` alt alanına gider; 06’daki yerinde kart önerisi [07](dokumanlar/07-IL-ALT-ALANLARI-VE-BASKANLIK-SAYFASI.md) ile değişti.
- Sağ sosyal akış bütün kamusal sayfalarda sürekli görünür; 04’teki sayfa bazında gizleme önerisi 06 ile geçersizdir. Mobilde de gerçek akış önizlemesi korunur. Yönetim/2FA ekranlarına sosyal akış eklenmez.
- İl sitesi düzeni: sağ üst banner/başkan, solda son dört haber slider’ı; fotoğraf altında mailto düğmesi ve başkanın kendi X akışı; onun solunda merkez gündemi; küçük sağ alt büro konumu. Ortak sosyal sütun il sitelerinde de korunur. İl verisi/yetki/cache sınırları sunucuda kontrol edilir; DNS/API erişimi henüz kurulmadı.
- İlçe seçimi yalnızca başkan hakkında bilgi, başkanlık iletişim bilgileri ve büro konum haritasını gösterir; ilçe haberi/etkinliği/duyurusu/gündemi eklenmez. Ortak sosyal sütun korunur. URL ve sayfa/panel davranışı henüz öneridir; güncel kapsam [08](dokumanlar/08-ILCE-BASKANLIGI-KAPSAMI.md) içindedir.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
