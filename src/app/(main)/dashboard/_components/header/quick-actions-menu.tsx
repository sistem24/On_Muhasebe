"use client";

import Link from "next/link";

import { Banknote, ContactRound, Package, Plus, ReceiptText, Settings, SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const QUICK_LINKS = [
  { label: "Fatura & e-İşlemler", href: "/dashboard/invoice", icon: ReceiptText, moduleId: "invoice" },
  { label: "Cari Hesaplar", href: "/dashboard/crm", icon: ContactRound, moduleId: "crm" },
  { label: "Stok & Hizmet", href: "/dashboard/products", icon: Package, moduleId: "products" },
  { label: "Patron Paneli & Finans", href: "/dashboard/finance", icon: Banknote, moduleId: "finance" },
] as const;

export function QuickActionsMenu({ hiddenModules = [] }: { hiddenModules?: string[] }) {
  const visibleLinks = QUICK_LINKS.filter((item) => !hiddenModules.includes(item.moduleId));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5">
          <Plus className="size-3.5" />
          <span className="hidden md:inline">Hızlı Menü</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Hızlı Geçiş</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {visibleLinks.map((item) => (
            <DropdownMenuItem key={item.href} asChild>
              <Link href={item.href} prefetch={false} className="flex items-center gap-2">
                <item.icon className="size-4" />
                <span>{item.label}</span>
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings" prefetch={false} className="flex items-center gap-2">
            <SlidersHorizontal className="size-4" />
            <span>Menü & Firma Yönetimi</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/roles" prefetch={false} className="flex items-center gap-2">
            <Settings className="size-4" />
            <span>Roller & Yetkiler</span>
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
