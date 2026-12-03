import packageJson from "../../package.json";

const currentYear = new Date().getFullYear();

export const APP_CONFIG = {
  name: "OnMuhasebe SaaS",
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  version: packageJson.version,
  copyright: `© ${currentYear}, OnMuhasebe SaaS.`,
  meta: {
    title: "OnMuhasebe — Ön Muhasebe, Üretim, İK ve Varlık Yönetim Platformu",
    description:
      "Modern KOBİ'ler için geliştirilmiş çoklu kiracılı (Multi-Tenant), yapay zeka asistanlı ön muhasebe, üretim (MRP), personel puantaj ve varlık yönetim platformu.",
  },
};
