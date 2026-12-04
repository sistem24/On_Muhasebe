/**
 * Yasal metinlerin sürümü ve onay başlığı (istemci + sunucu ortak).
 * Metinlerde esaslı bir değişiklik yapıldığında sürüm güncellenir; kullanıcının onayladığı sürüm saklanır.
 */
export const LEGAL_VERSION = "2026-12-04";

/** JSON-LD ve meta etiketlerinde kullanılan ISO 8601 zaman damgası. */
export const LEGAL_MODIFIED_TIME = `${LEGAL_VERSION}T12:00:00+03:00`;

/** Kayıt ve davet kabulünde, metinlerin okunduğu beyanı bu başlıkla sunucuya iletilir (değer: LEGAL_VERSION). */
export const LEGAL_ACCEPT_HEADER = "x-legal-accepted";

export const LEGAL_ROUTES = {
  privacy: "/yasal/aydinlatma-metni",
  terms: "/yasal/kullanim-kosullari",
  cookies: "/yasal/cerez-politikasi",
} as const;

export const LEGAL_ACCEPTANCE_ERROR_CODE = "LEGAL_ACCEPTANCE_REQUIRED";
