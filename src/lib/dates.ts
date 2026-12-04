/**
 * Tarayıcının yerel tarihini yyyy-mm-dd olarak verir (form varsayılanları için).
 * `toISOString()` UTC'ye çevirdiği için Türkiye'de (UTC+3) gece yarısından sonraki ilk saatlerde
 * ve yerel gece yarısında oluşturulan tarihlerde bir önceki günü döndürür; bu yüzden kullanılmaz.
 */
export function localIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
