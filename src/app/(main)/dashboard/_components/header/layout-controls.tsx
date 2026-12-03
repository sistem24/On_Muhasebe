"use client";

import { Settings } from "lucide-react";
import { useShallow } from "zustand/react/shallow";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { fontOptions } from "@/lib/fonts/registry";
import { PREFERENCE_REGISTRY } from "@/lib/preferences/preferences-config";
import { THEME_PRESET_OPTIONS } from "@/lib/preferences/theme";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

export function LayoutControls() {
  const { values, resolvedThemeMode, setPreference, resetPreferences } = usePreferencesStore(
    useShallow((state) => ({
      values: state.values,
      resolvedThemeMode: state.resolvedThemeMode,
      setPreference: state.setPreference,
      resetPreferences: state.resetPreferences,
    })),
  );

  const {
    theme_mode: themeMode,
    theme_preset: themePreset,
    content_layout: contentLayout,
    navbar_style: navbarStyle,
    sidebar_variant: variant,
    sidebar_collapsible: collapsible,
    font,
    font_scale: fontScale,
    table_density: tableDensity,
  } = values;

  const onThemePresetChange = (value: string) => {
    const preset = PREFERENCE_REGISTRY.theme_preset.values.find((item) => item === value);
    if (!preset) return;
    setPreference("theme_preset", preset);
  };

  const onThemeModeChange = (value: string) => {
    const mode = PREFERENCE_REGISTRY.theme_mode.values.find((item) => item === value);
    if (!mode) return;
    setPreference("theme_mode", mode);
  };

  const onContentLayoutChange = (value: string) => {
    const layout = PREFERENCE_REGISTRY.content_layout.values.find((item) => item === value);
    if (!layout) return;
    setPreference("content_layout", layout);
  };

  const onNavbarStyleChange = (value: string) => {
    const style = PREFERENCE_REGISTRY.navbar_style.values.find((item) => item === value);
    if (!style) return;
    setPreference("navbar_style", style);
  };

  const onSidebarStyleChange = (value: string) => {
    const nextVariant = PREFERENCE_REGISTRY.sidebar_variant.values.find((item) => item === value);
    if (!nextVariant) return;
    setPreference("sidebar_variant", nextVariant);
  };

  const onSidebarCollapseModeChange = (value: string) => {
    const nextCollapsible = PREFERENCE_REGISTRY.sidebar_collapsible.values.find((item) => item === value);
    if (!nextCollapsible) return;
    setPreference("sidebar_collapsible", nextCollapsible);
  };

  const onFontChange = (value: string) => {
    const nextFont = PREFERENCE_REGISTRY.font.values.find((item) => item === value);
    if (!nextFont) return;
    setPreference("font", nextFont);
  };

  const onFontScaleChange = (value: string) => {
    const nextScale = PREFERENCE_REGISTRY.font_scale.values.find((item) => item === value);
    if (!nextScale) return;
    setPreference("font_scale", nextScale);
  };

  const onTableDensityChange = (value: string) => {
    const nextDensity = PREFERENCE_REGISTRY.table_density.values.find((item) => item === value);
    if (!nextDensity) return;
    setPreference("table_density", nextDensity);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon" aria-label="Görünüm ve Tema Tercihleri">
          <Settings />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="flex flex-col gap-4">
          <div className="space-y-1">
            <h4 className="text-body leading-none font-medium">Görünüm ve Tema</h4>
            <p className="text-muted-foreground text-caption">Tema, yazı boyutu ve tablo yoğunluğunu özelleştirin.</p>
          </div>
          <div className="**:data-[slot=toggle-group-item]:text-caption space-y-3 **:data-[slot=toggle-group]:w-full **:data-[slot=toggle-group-item]:flex-1">
            <div className="space-y-1">
              <Label className="text-caption font-medium">Tema</Label>
              <Select value={themePreset} onValueChange={onThemePresetChange}>
                <SelectTrigger size="sm" className="text-caption w-full">
                  <SelectValue placeholder="Tema seçin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {THEME_PRESET_OPTIONS.map((preset) => (
                      <SelectItem key={preset.value} className="text-caption" value={preset.value}>
                        <span
                          className="size-2.5 rounded-full"
                          style={{
                            backgroundColor: resolvedThemeMode === "dark" ? preset.primary.dark : preset.primary.light,
                          }}
                        />
                        {preset.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-caption font-medium">Yazı Tipi</Label>
              <Select value={font} onValueChange={onFontChange}>
                <SelectTrigger size="sm" className="text-caption w-full">
                  <SelectValue placeholder="Yazı tipi seçin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {fontOptions.map((item) => (
                      <SelectItem key={item.key} className="text-caption" value={item.key}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-caption font-medium">Yazı Boyutu</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                value={fontScale}
                onValueChange={onFontScaleChange}
              >
                <ToggleGroupItem value="sm" aria-label="Küçük yazı">
                  Küçük
                </ToggleGroupItem>
                <ToggleGroupItem value="md" aria-label="Normal yazı">
                  Normal
                </ToggleGroupItem>
                <ToggleGroupItem value="lg" aria-label="Büyük yazı">
                  Büyük
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-caption font-medium">Tablo Yoğunluğu</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                value={tableDensity}
                onValueChange={onTableDensityChange}
              >
                <ToggleGroupItem value="comfortable" aria-label="Rahat görünüm">
                  Rahat
                </ToggleGroupItem>
                <ToggleGroupItem value="compact" aria-label="Kompakt görünüm">
                  Kompakt
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-caption font-medium">Renk Modu</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                value={themeMode}
                onValueChange={onThemeModeChange}
              >
                <ToggleGroupItem value="light" aria-label="Açık mod">
                  Açık
                </ToggleGroupItem>
                <ToggleGroupItem value="dark" aria-label="Koyu mod">
                  Koyu
                </ToggleGroupItem>
                <ToggleGroupItem value="system" aria-label="Sistem modu">
                  Sistem
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-caption font-medium">Sayfa Genişliği</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                value={contentLayout}
                onValueChange={onContentLayoutChange}
              >
                <ToggleGroupItem value="centered" aria-label="Ortalanmış">
                  Ortalanmış
                </ToggleGroupItem>
                <ToggleGroupItem value="full-width" aria-label="Tam Genişlik">
                  Tam Genişlik
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-caption font-medium">Üst Bar</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                value={navbarStyle}
                onValueChange={onNavbarStyleChange}
              >
                <ToggleGroupItem value="sticky" aria-label="Sabit üst bar">
                  Sabit
                </ToggleGroupItem>
                <ToggleGroupItem value="scroll" aria-label="Kayan üst bar">
                  Kayan
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-caption font-medium">Menü Görünümü</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                value={variant}
                onValueChange={onSidebarStyleChange}
              >
                <ToggleGroupItem value="inset" aria-label="İçerik içi">
                  İçerik
                </ToggleGroupItem>
                <ToggleGroupItem value="sidebar" aria-label="Klasik menü">
                  Klasik
                </ToggleGroupItem>
                <ToggleGroupItem value="floating" aria-label="Yüzen menü">
                  Yüzen
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-caption font-medium">Menü Daraltma</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                value={collapsible}
                onValueChange={onSidebarCollapseModeChange}
              >
                <ToggleGroupItem value="icon" aria-label="İkon modu">
                  İkon
                </ToggleGroupItem>
                <ToggleGroupItem value="offcanvas" aria-label="Gizle">
                  Gizle
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-caption w-full"
              onClick={resetPreferences}
            >
              Varsayılana Dön
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
