/** Better Auth hata kodlarının Türkçe karşılıkları (istemci tarafında gösterim için). */
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-posta veya şifre hatalı.",
  INVALID_EMAIL: "Geçerli bir e-posta adresi giriniz.",
  INVALID_PASSWORD: "Şifre hatalı.",
  EMAIL_NOT_VERIFIED: "E-posta adresiniz henüz doğrulanmadı.",
  USER_ALREADY_EXISTS: "Bu e-posta adresiyle kayıtlı bir hesap zaten var.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Bu e-posta adresiyle kayıtlı bir hesap zaten var.",
  PASSWORD_TOO_SHORT: "Şifre en az 8 karakter olmalıdır.",
  PASSWORD_TOO_LONG: "Şifre çok uzun.",
  LEGAL_ACCEPTANCE_REQUIRED: "Devam etmek için Kullanım Koşulları ve KVKK Aydınlatma Metni'ni okuduğunuzu onaylayın.",
  INVALID_TOKEN: "Bağlantının süresi dolmuş ya da daha önce kullanılmış. Lütfen yeni bir bağlantı isteyin.",
  TOKEN_EXPIRED: "Bağlantının süresi dolmuş. Lütfen yeni bir bağlantı isteyin.",
  FAILED_TO_CREATE_SESSION: "Hesabınız pasif durumda. Firma yöneticinizle iletişime geçin.",
  USER_NOT_FOUND: "Kullanıcı bulunamadı.",
};

export interface AuthClientError {
  code?: string;
  message?: string;
  status?: number;
}

export function authErrorMessage(error: AuthClientError | null | undefined, fallback = "İşlem tamamlanamadı."): string {
  if (!error) return fallback;
  if (error.status === 429) return "Çok fazla deneme yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.";
  return (error.code && MESSAGES[error.code]) || fallback;
}

/** `?next=` gibi yönlendirme parametrelerini yalnızca uygulama içi göreli yollarla sınırlar (open redirect koruması). */
export function safeInternalPath(value: string | null | undefined, fallback = "/dashboard/default"): string {
  if (!value?.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
