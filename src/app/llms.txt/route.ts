import { absoluteUrl, SEO } from "@/config/seo";

/**
 * `/llms.txt`: yapay zekâ tarayıcılarına ve özetleyici ajanlara sitenin kapsamını, sınırlarını ve
 * kanonik bağlantılarını tek dosyada anlatır. Metinler `src/config/seo.ts` ve Landing içeriğiyle
 * aynı iddiaları taşır; ürün kapsamı değiştiğinde bu dosya da güncellenmelidir.
 */
export function GET() {
  const body = `# ${SEO.shortName}

> ${SEO.description}

## Kapsam

- Cari hesap: kart, tarih sıralı ekstre, yürüyen bakiye, vade yaşlandırma, mutabakat.
- Stok: kart, fiyat geçmişi, kritik stok, hareketler, eksi stok kontrolü.
- Fatura: satış ve alış, iskonto, KDV, tevkifat, döviz kuru, iptal kuralları.
- Finans: kasa, banka, virman, gider ödemesi, çek portföyü.
- Raporlar: net satış/alış, KDV özeti, dönem karşılaştırması, patron paneli.
- Yönetim: kullanıcı ve rol izinleri, denetim kaydı, firma ayarları.

## Önemli sınırlar

- Platform resmî muhasebe, beyanname veya mali müşavirlik hizmeti sunmaz; mali müşavire aktarılacak veriyi düzenler.
- e-Fatura, e-Arşiv ve e-İrsaliye altyapısı hazırdır; canlı kullanım özel entegratör sözleşmesine bağlıdır.
- Fiyat ve plan bilgisi henüz yayınlanmamıştır.

## Sayfalar

- [Ana sayfa](${absoluteUrl("/")}): ürün tanıtımı, özellikler, modüller, güvenlik, SSS.
- [KVKK Aydınlatma Metni](${absoluteUrl(SEO.routes.privacy)}): veri sorumlusu, işleme amacı, aktarım, saklama, ilgili kişi hakları.
- [Kullanım Koşulları](${absoluteUrl(SEO.routes.terms)}): taraflar, hizmetin niteliği, abonelik, sorumluluk.

## Kaynaklar

- Site haritası: ${absoluteUrl("/sitemap.xml")}
- Tarama kuralları: ${absoluteUrl("/robots.txt")}

## Dil

- ${SEO.language}
`;

  return new Response(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
