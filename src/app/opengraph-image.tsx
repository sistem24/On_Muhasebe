import type { CSSProperties } from "react";

import { ImageResponse } from "next/og";

import { APP_CONFIG } from "@/config/app-config";

export const alt = "OnMuhasebe — KOBİ'ler için ön muhasebe, cari, stok, fatura ve finans platformu";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Sosyal paylaşım görseli (Open Graph / Twitter). ImageResponse yalnızca satır içi stil ve
 * piksel değerleri kabul eder; bu dosya tipografi denetiminin bilinçli istisnasıdır.
 */
const styles: Record<string, CSSProperties> = {
  canvas: {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    padding: "72px 80px",
    background: "linear-gradient(135deg, #0a0a0a 0%, #17191e 55%, #0d0f12 100%)",
    color: "#fafafa",
  },
  topRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
  },
  brand: {
    display: "flex",
    alignItems: "center",
  },
  mark: {
    width: 52,
    height: 52,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: "7px solid #ffffff",
    borderRadius: 14,
    transform: "rotate(45deg)",
    marginRight: 26,
  },
  markInner: {
    width: 14,
    height: 14,
    borderRadius: 999,
    background: "#ffffff",
  },
  wordmark: {
    fontSize: 34,
    fontWeight: 600,
    letterSpacing: "-0.02em",
  },
  chip: {
    display: "flex",
    alignItems: "center",
    border: "1px solid #2c2f36",
    background: "#15171b",
    borderRadius: 999,
    padding: "10px 22px",
    fontSize: 22,
    color: "#d4d4d8",
  },
  body: {
    display: "flex",
    flexDirection: "column",
    marginTop: 78,
  },
  eyebrow: {
    fontSize: 22,
    letterSpacing: "0.14em",
    color: "#a1a1aa",
    marginBottom: 22,
  },
  title: {
    fontSize: 78,
    lineHeight: 1.06,
    fontWeight: 600,
    letterSpacing: "-0.035em",
    maxWidth: 960,
  },
  subtitle: {
    fontSize: 30,
    lineHeight: 1.4,
    color: "#a1a1aa",
    marginTop: 30,
  },
  bottomRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    marginTop: "auto",
    paddingTop: 48,
    borderTop: "1px solid #262930",
    fontSize: 22,
    color: "#71717a",
  },
};

export default function OpengraphImage() {
  const host = new URL(APP_CONFIG.url).host;

  return new ImageResponse(
    <div style={styles.canvas}>
      <div style={styles.topRow}>
        <div style={styles.brand}>
          <div style={styles.mark}>
            <div style={styles.markInner} />
          </div>
          <div style={styles.wordmark}>OnMuhasebe</div>
        </div>
        <div style={styles.chip}>KVKK uyumlu · Çok kiracılı</div>
      </div>

      <div style={styles.body}>
        <div style={styles.eyebrow}>KOBİ'LER İÇİN ÖN MUHASEBE PLATFORMU</div>
        <div style={styles.title}>Ön muhasebe,</div>
        <div style={styles.title}>tek panelde.</div>
        <div style={styles.subtitle}>Cari · Stok · Fatura · Kasa/Banka · Çek · Raporlama</div>
      </div>

      <div style={styles.bottomRow}>
        <div>Kuruş hassasiyetli finans, rol bazlı yetki, denetim kaydı.</div>
        <div>{host}</div>
      </div>
    </div>,
    size,
  );
}
