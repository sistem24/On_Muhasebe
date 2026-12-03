"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Building2, LogOut, Settings, ShieldCheck, UserRound } from "lucide-react";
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
import { authClient } from "@/lib/auth-client";
import { getInitials } from "@/lib/utils";

interface AccountSwitcherProps {
  readonly user: {
    readonly name: string;
    readonly email: string;
    readonly image?: string | null;
    readonly roleName: string;
  };
  readonly tenantName: string;
  readonly isAuthenticated: boolean;
}

export function AccountSwitcher({ user, tenantName, isAuthenticated }: AccountSwitcherProps) {
  const router = useRouter();

  async function handleSignOut() {
    try {
      await authClient.signOut();
      toast.success("Oturumunuz kapatıldı.");
      router.push("/auth/v2/login");
      router.refresh();
    } catch {
      toast.error("Çıkış işlemi sırasında hata oluştu.");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="focus-visible:ring-ring rounded-lg focus-visible:ring-2 focus-visible:outline-none"
          aria-label="Kullanıcı menüsü"
        >
          <Avatar className="size-8 rounded-lg">
            <AvatarImage src={user.image ?? undefined} alt={user.name} />
            <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-60 space-y-1 rounded-lg" side="bottom" align="end" sideOffset={4}>
        <DropdownMenuLabel className="p-0 font-normal">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <Avatar className="size-9 rounded-lg">
              <AvatarImage src={user.image ?? undefined} alt={user.name} />
              <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
            </Avatar>
            <div className="text-body grid min-w-0 flex-1 text-left leading-tight">
              <span className="truncate font-semibold">{user.name}</span>
              <span className="text-muted-foreground text-caption truncate">{user.email}</span>
              <span className="text-primary text-caption mt-0.5 flex items-center gap-1 truncate font-medium">
                <Building2 className="size-3 shrink-0" />
                {tenantName} • {user.roleName}
              </span>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/dashboard/profile" prefetch={false}>
              <UserRound />
              Profilim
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
              Yetkiler (RBAC)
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
              Giriş Ekranına Git
            </Link>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
