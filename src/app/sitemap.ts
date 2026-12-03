import type { MetadataRoute } from "next";

import { APP_CONFIG } from "@/config/app-config";

const PUBLIC_ROUTES = [
  "/",
  "/dashboard/default",
  "/dashboard/executive",
  "/dashboard/finance",
  "/dashboard/crm",
  "/dashboard/products",
  "/dashboard/logistics",
  "/dashboard/production",
  "/dashboard/invoice",
  "/dashboard/e-documents",
  "/dashboard/hr",
  "/dashboard/calendar",
  "/dashboard/assets",
  "/dashboard/analytics",
  "/dashboard/profile",
  "/dashboard/settings",
  "/dashboard/users",
  "/dashboard/roles",
  "/auth/v2/login",
  "/auth/v2/register",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_ROUTES.map((route) => ({
    url: new URL(route, APP_CONFIG.url).href,
  }));
}
