"use client";

import Link from "next/link";

import { useShallow } from "zustand/react/shallow";

import { AppLogo } from "@/components/app-logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { APP_CONFIG } from "@/config/app-config";
import { sidebarItems } from "@/navigation/sidebar/sidebar-items";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import { SupportCard } from "./support-card";

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  readonly tenantName: string;
  readonly hiddenModules: readonly string[];
  readonly user: {
    readonly name: string;
    readonly email: string;
    readonly image?: string | null;
  };
  readonly isAuthenticated: boolean;
}

export function AppSidebar({ tenantName, hiddenModules, user, isAuthenticated, ...props }: AppSidebarProps) {
  const { sidebarVariant, sidebarCollapsible, isSynced } = usePreferencesStore(
    useShallow((s) => ({
      sidebarVariant: s.values.sidebar_variant,
      sidebarCollapsible: s.values.sidebar_collapsible,
      isSynced: s.isSynced,
    })),
  );

  const variant = isSynced ? sidebarVariant : props.variant;
  const collapsible = isSynced ? sidebarCollapsible : props.collapsible;

  return (
    <Sidebar {...props} variant={variant} collapsible={collapsible}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <Link prefetch={false} href="/dashboard/default">
                <AppLogo />
                <div className="grid min-w-0 flex-1 text-left leading-tight">
                  <span className="text-body truncate font-semibold">{APP_CONFIG.name}</span>
                  <span className="text-muted-foreground text-caption truncate">{tenantName}</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={sidebarItems} hiddenModules={hiddenModules} />
      </SidebarContent>
      <SidebarFooter>
        <SupportCard />
        <NavUser user={user} isAuthenticated={isAuthenticated} />
      </SidebarFooter>
    </Sidebar>
  );
}
