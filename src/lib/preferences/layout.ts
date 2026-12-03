// Sidebar Variant
const SIDEBAR_VARIANT_OPTIONS = [
  { label: "Sidebar", value: "sidebar" },
  { label: "Inset", value: "inset" },
  { label: "Floating", value: "floating" },
] as const;
export const SIDEBAR_VARIANT_VALUES = SIDEBAR_VARIANT_OPTIONS.map((v) => v.value);
export type SidebarVariant = (typeof SIDEBAR_VARIANT_VALUES)[number];

// Sidebar Collapsible
const SIDEBAR_COLLAPSIBLE_OPTIONS = [
  { label: "Icon", value: "icon" },
  { label: "Offcanvas", value: "offcanvas" },
] as const;
export const SIDEBAR_COLLAPSIBLE_VALUES = SIDEBAR_COLLAPSIBLE_OPTIONS.map((v) => v.value);
export type SidebarCollapsible = (typeof SIDEBAR_COLLAPSIBLE_VALUES)[number];

// Content Layout
const CONTENT_LAYOUT_OPTIONS = [
  { label: "Centered", value: "centered" },
  { label: "Full Width", value: "full-width" },
] as const;
export const CONTENT_LAYOUT_VALUES = CONTENT_LAYOUT_OPTIONS.map((v) => v.value);
export type ContentLayout = (typeof CONTENT_LAYOUT_VALUES)[number];

// Navbar Style
const NAVBAR_STYLE_OPTIONS = [
  { label: "Sticky", value: "sticky" },
  { label: "Scroll", value: "scroll" },
] as const;
export const NAVBAR_STYLE_VALUES = NAVBAR_STYLE_OPTIONS.map((v) => v.value);
export type NavbarStyle = (typeof NAVBAR_STYLE_VALUES)[number];

// Font Scale
export const FONT_SCALE_OPTIONS = [
  { label: "Küçük", value: "sm" },
  { label: "Normal", value: "md" },
  { label: "Büyük", value: "lg" },
] as const;
export const FONT_SCALE_VALUES = FONT_SCALE_OPTIONS.map((v) => v.value);
export type FontScale = (typeof FONT_SCALE_VALUES)[number];

// Table Density
export const TABLE_DENSITY_OPTIONS = [
  { label: "Rahat", value: "comfortable" },
  { label: "Kompakt", value: "compact" },
] as const;
export const TABLE_DENSITY_VALUES = TABLE_DENSITY_OPTIONS.map((v) => v.value);
export type TableDensity = (typeof TABLE_DENSITY_VALUES)[number];
