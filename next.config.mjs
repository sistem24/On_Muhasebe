const isDev = process.env.NODE_ENV === "development";

/**
 * Güvenlik başlıkları. Tüm dış servisler (TCMB, Gemini, Resend) sunucudan çağrıldığı için tarayıcı yalnızca
 * kendi kökenine bağlanır. Next.js satır içi betikleri nonce'suz kullandığından 'unsafe-inline' gerekir;
 * nonce'lu CSP tüm sayfaları dinamik yapacağı için tercih edilmedi. 'unsafe-eval' yalnızca geliştirmede.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HSTS yalnızca üretimde (HTTPS arkasında); Nginx de aynı başlığı ekleyebilir.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  reactCompiler: true,
  poweredByHeader: false,
  turbopack: {
    resolveAlias: {
      // Projenin tipografi rollerini tanıyan cn (src/lib/cn.ts). shadcn bileşenleri dâhil tüm `from "cn"` içe aktarımları.
      cn: "./src/lib/cn.ts",
    },
  },
  serverExternalPackages: ["pg", "@prisma/adapter-pg", "@prisma/client", "pptxgenjs", "exceljs", "jspdf"],
  compiler: {
    removeConsole: process.env.NODE_ENV === "production",
  },
  async redirects() {
    return [
      {
        source: "/dashboard",
        destination: "/dashboard/default",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
