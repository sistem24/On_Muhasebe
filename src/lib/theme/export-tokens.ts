/**
 * PDF (makbuz, fatura, ekstre), Excel (.xlsx), PowerPoint (.pptx) ve e-posta
 * çıktılarının aktif SaaS temasıyla görsel tutarlılığını sağlayan token sözlüğü.
 */
export const EXPORT_THEME_TOKENS = {
  default: { primary: "#18181B", text: "#09090B", muted: "#71717A", surface: "#FAFAFA", border: "#E4E4E7" },
  "bst-fusion": { primary: "#2563EB", text: "#0F172A", muted: "#64748B", surface: "#F8FAFC", border: "#E2E8F0" },
  "ocean-blue": { primary: "#0284C7", text: "#0C1926", muted: "#546E7A", surface: "#F4F9FC", border: "#D5E5EE" },
  "midnight-dark": { primary: "#3B82F6", text: "#0F172A", muted: "#475569", surface: "#F8FAFC", border: "#CBD5E1" },
  "silver-light": { primary: "#3F4754", text: "#1F1F1F", muted: "#6B6B6B", surface: "#F7F7F7", border: "#DEDEDE" },
  emerald: { primary: "#059669", text: "#0D241C", muted: "#587067", surface: "#F5FAF7", border: "#D4E6DD" },
  "royal-purple": { primary: "#7C3AED", text: "#1B112E", muted: "#6A5E80", surface: "#FAF8FC", border: "#E3DCF0" },
  brutalist: { primary: "#DC2626", text: "#111827", muted: "#6B7280", surface: "#F9FAFB", border: "#D1D5DB" },
  "soft-pop": { primary: "#4F46E5", text: "#1E1B4B", muted: "#6366F1", surface: "#F5F3FF", border: "#DDD6FE" },
  tangerine: { primary: "#EA580C", text: "#1C1917", muted: "#78716C", surface: "#FFF7ED", border: "#FED7AA" },
} as const;

export type ExportThemeKey = keyof typeof EXPORT_THEME_TOKENS;

export function getExportThemeTokens(themeKey: string | null | undefined) {
  if (themeKey && themeKey in EXPORT_THEME_TOKENS) {
    return EXPORT_THEME_TOKENS[themeKey as ExportThemeKey];
  }
  return EXPORT_THEME_TOKENS["bst-fusion"];
}
