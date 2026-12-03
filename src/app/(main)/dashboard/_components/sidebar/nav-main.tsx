"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "cn";
import { ChevronRight } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import type {
  NavBadge,
  NavGroup,
  NavMainItem,
  NavMainLinkItem,
  NavMainParentItem,
} from "@/navigation/sidebar/sidebar-items";

interface NavMainProps {
  readonly items: readonly NavGroup[];
  readonly hiddenModules?: readonly string[];
}

function CollapsedIconFallback({ title }: { title: string }) {
  return (
    // tipografi-istisna: 16px simge kutusu içindeki baş harf, simge boyutu gibi davranır
    <span className="flex size-4 shrink-0 items-center justify-center rounded-xs text-[10px] font-medium outline">
      {title.slice(0, 1)}
    </span>
  );
}

function hasSubItems(item: NavMainItem): item is NavMainParentItem {
  return Boolean(item.subItems?.length);
}

export function NavMain({ items, hiddenModules = [] }: NavMainProps) {
  const path = usePathname();
  const { state, isMobile } = useSidebar();
  const isCollapsedDesktop = state === "collapsed" && !isMobile;

  const isItemActive = (item: NavMainItem) => {
    if (hasSubItems(item)) {
      return item.subItems.some((sub) => path.startsWith(sub.url));
    }
    return path === item.url;
  };

  const isSubItemActive = (url: string) => path === url;

  const visibleGroups = items
    .map((group) => ({
      ...group,
      items: group.items
        .filter((item) => !hiddenModules.includes(item.id))
        .map((item) =>
          item.subItems ? { ...item, subItems: item.subItems.filter((sub) => !hiddenModules.includes(sub.id)) } : item,
        )
        .filter((item) => !item.subItems || item.subItems.length > 0),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      {visibleGroups.map((group) => (
        <SidebarGroup key={group.id}>
          {group.label && (
            <SidebarGroupLabel className="group-data-[collapsible=icon]:pointer-events-none">
              {group.label}
            </SidebarGroupLabel>
          )}
          <SidebarGroupContent>
            <SidebarMenu>
              {group.items.map((item) => {
                if (!hasSubItems(item)) {
                  return (
                    <NavLinkItem
                      key={item.id}
                      item={item}
                      isActive={isItemActive(item)}
                      showIconFallback={isCollapsedDesktop}
                    />
                  );
                }

                return (
                  <NavGridPopoverItem
                    key={item.id}
                    item={item}
                    isActive={isItemActive(item)}
                    isSubItemActive={isSubItemActive}
                    showIconFallback={isCollapsedDesktop}
                  />
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
}

function NavItemIcon({
  icon: Icon,
  title,
  showFallback,
}: {
  readonly icon?: NavMainItem["icon"];
  readonly title: string;
  readonly showFallback: boolean;
}) {
  if (Icon) {
    return <Icon />;
  }
  if (showFallback) {
    return <CollapsedIconFallback title={title} />;
  }
  return null;
}

function NavLinkItem({
  item,
  isActive,
  showIconFallback,
}: {
  readonly item: NavMainLinkItem;
  readonly isActive: boolean;
  readonly showIconFallback: boolean;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild aria-disabled={item.disabled} tooltip={item.title} isActive={isActive}>
        <Link
          prefetch={false}
          href={item.url}
          target={item.newTab ? "_blank" : undefined}
          rel={item.newTab ? "noreferrer" : undefined}
        >
          <NavItemIcon icon={item.icon} title={item.title} showFallback={showIconFallback} />
          <span>{item.title}</span>
        </Link>
      </SidebarMenuButton>
      <NavItemBadge badge={item.badge} />
    </SidebarMenuItem>
  );
}

function NavGridPopoverItem({
  item,
  isActive,
  isSubItemActive,
  showIconFallback,
}: {
  readonly item: NavMainParentItem;
  readonly isActive: boolean;
  readonly isSubItemActive: (url: string) => boolean;
  readonly showIconFallback: boolean;
}) {
  return (
    <SidebarMenuItem>
      <Popover>
        <PopoverTrigger asChild>
          <SidebarMenuButton tooltip={item.title} isActive={isActive} disabled={item.disabled}>
            <NavItemIcon icon={item.icon} title={item.title} showFallback={showIconFallback} />
            <span>{item.title}</span>
            <ChevronRight className="ml-auto size-4" />
          </SidebarMenuButton>
        </PopoverTrigger>
        <PopoverContent side="right" align="start" sideOffset={12} className="w-80 p-2.5">
          <div className="border-border mb-2 border-b px-1.5 pb-1.5">
            <p className="text-foreground text-caption font-semibold">{item.title}</p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {item.subItems.map((subItem) => {
              const SubIcon = subItem.icon;
              const active = isSubItemActive(subItem.url);

              return (
                <Link
                  key={subItem.id}
                  prefetch={false}
                  href={subItem.url}
                  target={subItem.newTab ? "_blank" : undefined}
                  rel={subItem.newTab ? "noreferrer" : undefined}
                  className={cn(
                    "hover:border-border hover:bg-accent flex flex-col gap-1 rounded-md border border-transparent p-2 text-left transition-colors",
                    active && "border-primary/30 bg-accent text-accent-foreground",
                  )}
                >
                  <div className="text-foreground text-caption flex items-center gap-1.5 font-medium">
                    {SubIcon ? <SubIcon className="text-primary size-3.5 shrink-0" /> : null}
                    <span className="truncate">{subItem.title}</span>
                  </div>
                  {subItem.description ? (
                    <span className="text-muted-foreground text-caption line-clamp-2">{subItem.description}</span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
      <NavItemBadge badge={item.badge} />
    </SidebarMenuItem>
  );
}

function NavItemBadge({ badge }: { badge?: NavBadge }) {
  if (!badge) {
    return null;
  }

  return (
    <SidebarMenuBadge
      className={cn(
        "rounded-sm border px-1.5 capitalize",
        badge === "new" && "border-success/30 bg-success/10 text-success",
        badge === "soon" && "border-border bg-muted text-muted-foreground",
        badge === "updated" && "border-primary/30 bg-primary/10 text-primary",
      )}
    >
      {badge}
    </SidebarMenuBadge>
  );
}
