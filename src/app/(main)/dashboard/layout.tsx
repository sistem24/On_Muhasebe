import type { ReactNode } from "react";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { cn } from "cn";
import { AlertTriangle, Building2, Phone } from "lucide-react";

import { AppSidebar } from "@/app/(main)/dashboard/_components/sidebar/app-sidebar";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getSessionContext } from "@/lib/tenant-context";
import { getPreference } from "@/server/server-actions";

import { AccountSwitcher } from "./_components/header/account-switcher";
import { AiAssistantButton } from "./_components/header/ai-assistant-button";
import { LayoutControls } from "./_components/header/layout-controls";
import { QuickActionsMenu } from "./_components/header/quick-actions-menu";
import { SearchDialog } from "./_components/header/search-dialog";
import { ThemeSwitcher } from "./_components/header/theme-switcher";

export default async function Layout({ children }: Readonly<{ children: ReactNode }>) {
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";
  const [variant, collapsible, ctx] = await Promise.all([
    getPreference("sidebar_variant"),
    getPreference("sidebar_collapsible"),
    getSessionContext(),
  ]);

  if (ctx.dbReady && !ctx.authenticated) {
    redirect("/auth/v2/login");
  }

  if (ctx.dbReady && ctx.authenticated && !ctx.tenant) {
    redirect("/auth/v2/register");
  }

  const activeUser = ctx.user ?? {
    id: "preview",
    name: "Demo Yönetici",
    email: "info@demokobi.com.tr",
    image: null,
    roleName: "Önizleme",
  };

  const activeTenant = ctx.tenant ?? {
    id: "preview-tenant",
    name: "Demo KOBİ A.Ş.",
    slug: "demo-kobi",
    taxOffice: null,
    taxNumber: null,
    phone: "+90 (216) 555 00 00",
    email: "info@demokobi.com.tr",
    address: "İstanbul, Türkiye",
    baseCurrency: "TRY",
    hiddenModules: [],
    defaultTheme: "BST_FUSION",
  };

  return (
    <SidebarProvider
      defaultOpen={defaultOpen}
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 68)",
        } as React.CSSProperties
      }
    >
      <AppSidebar
        variant={variant}
        collapsible={collapsible}
        tenantName={activeTenant.name}
        hiddenModules={activeTenant.hiddenModules}
        user={activeUser}
        isAuthenticated={ctx.authenticated}
      />
      <SidebarInset
        className={cn(
          "[html[data-content-layout=centered]_&>*]:mx-auto",
          "[html[data-content-layout=centered]_&>*]:w-full",
          "[html[data-content-layout=centered]_&>*]:max-w-screen-2xl",
          "peer-data-[variant=inset]:border",
          "[--dashboard-header-height:--spacing(12)]",
          "min-w-0 overflow-x-clip",
        )}
      >
        <header
          className={cn(
            "flex h-12 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12",
            "[html[data-navbar-style=sticky]_&]:bg-background/50 [html[data-navbar-style=sticky]_&]:sticky [html[data-navbar-style=sticky]_&]:top-0 [html[data-navbar-style=sticky]_&]:z-50 [html[data-navbar-style=sticky]_&]:overflow-hidden [html[data-navbar-style=sticky]_&]:rounded-t-[inherit] [html[data-navbar-style=sticky]_&]:backdrop-blur-md",
          )}
        >
          <div className="flex w-full items-center justify-between gap-2 px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-1 lg:gap-2">
              <SidebarTrigger className="-ml-1" />
              <Separator
                orientation="vertical"
                className="mx-2 data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center"
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="border-border bg-muted/40 text-foreground text-caption hidden items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium lg:flex">
                    <Building2 className="text-primary size-3.5 shrink-0" />
                    <span className="max-w-44 truncate">{activeTenant.name}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent align="start" className="text-caption space-y-1">
                  <p className="font-medium">{activeTenant.name}</p>
                  {activeTenant.phone ? (
                    <p className="flex items-center gap-1 opacity-90">
                      <Phone className="size-3" /> {activeTenant.phone}
                    </p>
                  ) : null}
                  {activeTenant.address ? <p className="opacity-90">{activeTenant.address}</p> : null}
                </TooltipContent>
              </Tooltip>
              <SearchDialog hiddenModules={activeTenant.hiddenModules} />
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <QuickActionsMenu hiddenModules={activeTenant.hiddenModules} />
              <AiAssistantButton tenantName={activeTenant.name} />
              <LayoutControls />
              <ThemeSwitcher />
              <AccountSwitcher user={activeUser} tenantName={activeTenant.name} isAuthenticated={ctx.authenticated} />
            </div>
          </div>
        </header>

        {!ctx.dbReady ? (
          <div className="border-warning/30 bg-warning/10 text-foreground text-caption flex items-center gap-2 border-b px-4 py-2 lg:px-6">
            <AlertTriangle className="text-warning size-4 shrink-0" />
            <span>
              PostgreSQL bağlantısı aktif değil — şu an önizleme modundasınız. Canlı oturum ve kayıt için yerel
              PostgreSQL servisini başlatıp <code className="font-mono">npm run db:push</code> çalıştırın.
            </span>
          </div>
        ) : null}

        {/* Pages can set data-content-padding="false" to render full-bleed app layouts. */}
        <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden p-4 has-data-[content-padding=false]:p-0 md:p-6 md:has-data-[content-padding=false]:p-0">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
