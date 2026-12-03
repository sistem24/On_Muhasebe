const THEME_MODE_OPTIONS = [
  { label: "Light", value: "light" },
  { label: "Dark", value: "dark" },
  { label: "System", value: "system" },
] as const;

export const THEME_MODE_VALUES = THEME_MODE_OPTIONS.map((o) => o.value);
export type ThemeMode = (typeof THEME_MODE_VALUES)[number];
export type ResolvedThemeMode = "light" | "dark";

// --- generated:themePresets:start ---

export const THEME_PRESET_OPTIONS = [
  {
    label: "Default",
    value: "default",
    primary: {
      light: "oklch(0.205 0 0)",
      dark: "oklch(0.922 0 0)",
    },
  },
  {
    label: "Brutalist",
    value: "brutalist",
    primary: {
      light: "oklch(0.6489 0.237 26.9728)",
      dark: "oklch(0.7044 0.1872 23.1858)",
    },
  },
  {
    label: "BST Fusion",
    value: "bst-fusion",
    primary: {
      light: "oklch(0.546 0.215 262.88)",
      dark: "oklch(0.64 0.195 260)",
    },
  },
  {
    label: "Emerald",
    value: "emerald",
    primary: {
      light: "oklch(0.55 0.155 162)",
      dark: "oklch(0.68 0.16 162)",
    },
  },
  {
    label: "Midnight Dark",
    value: "midnight-dark",
    primary: {
      light: "oklch(0.45 0.17 264)",
      dark: "oklch(0.66 0.195 262)",
    },
  },
  {
    label: "Ocean Blue",
    value: "ocean-blue",
    primary: {
      light: "oklch(0.56 0.165 224)",
      dark: "oklch(0.68 0.155 218)",
    },
  },
  {
    label: "Royal Purple",
    value: "royal-purple",
    primary: {
      light: "oklch(0.54 0.22 292)",
      dark: "oklch(0.68 0.195 292)",
    },
  },
  {
    label: "Silver Light",
    value: "silver-light",
    primary: {
      light: "oklch(0.36 0.025 250)",
      dark: "oklch(0.84 0.01 250)",
    },
  },
  {
    label: "Soft Pop",
    value: "soft-pop",
    primary: {
      light: "oklch(0.5106 0.2301 276.9656)",
      dark: "oklch(0.6801 0.1583 276.9349)",
    },
  },
  {
    label: "Tangerine",
    value: "tangerine",
    primary: {
      light: "oklch(0.64 0.17 36.44)",
      dark: "oklch(0.64 0.17 36.44)",
    },
  },
] as const;

export const THEME_PRESET_VALUES = THEME_PRESET_OPTIONS.map((p) => p.value);

export type ThemePreset = (typeof THEME_PRESET_OPTIONS)[number]["value"];

// --- generated:themePresets:end ---
