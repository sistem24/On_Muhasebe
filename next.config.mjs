/** @type {import('next').NextConfig} */
const nextConfig = {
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
