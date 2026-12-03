"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { CircleUser, EllipsisVertical, LogOut, Settings, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { authClient } from "@/lib/auth-client";
import { getInitials } from "@/lib/utils";

export function NavUser({
  user,
  isAuthenticated,
}: {
  readonly user: {
    readonly name: string;
    readonly email: string;
    readonly image?: string | null;
  };
  readonly isAuthenticated: boolean;
}) {
  const { isMobile } = useSidebar();
  const router = useRouter();

  async function handleSignOut() {
    try {
      await authClient.signOut();
      toast.success("Oturum kapatıldı.");
      router.push("/auth/v2/login");
      router.refresh();
    } catch {
      toast.error("Çıkış yapılırken hata oluştu.");
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="h-8 w-8 rounded-lg">
                <AvatarImage src={user.image ?? undefined} alt={user.name} />
                <AvatarFallback className="rounded-lg">{getInitials(user.name)}</AvatarFallback>
              </Avatar>
              <div className="text-body grid flex-1 text-left leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="text-muted-foreground text-caption truncate">{user.email}</span>
              </div>
              <EllipsisVertical className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="text-body flex items-center gap-2 px-1 py-1.5 text-left">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage src={user.image ?? undefined} alt={user.name} />
                  <AvatarFallback className="rounded-lg">{getInitials(user.name)}</AvatarFallback>
                </Avatar>
                <div className="text-body grid flex-1 text-left leading-tight">
                  <span className="truncate font-medium">{user.name}</span>
                  <span className="text-muted-foreground text-caption truncate">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/profile" prefetch={false}>
                  <CircleUser />
                  Hesap Profili
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/settings" prefetch={false}>
                  <Settings />
                  Firma & Menü Ayarları
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/roles" prefetch={false}>
                  <ShieldCheck />
                  Roller & Yetkiler
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {isAuthenticated ? (
              <DropdownMenuItem onClick={handleSignOut}>
                <LogOut />
                Çıkış Yap
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem asChild>
                <Link href="/auth/v2/login" prefetch={false}>
                  <LogOut />
                  Giriş Yap
                </Link>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
