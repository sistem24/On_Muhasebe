"use server";

import { cookies } from "next/headers";

import {
  getPreferencePersistence,
  PREFERENCE_REGISTRY,
  type PreferenceKey,
  type PreferenceValueMap,
  parsePreference,
} from "@/lib/preferences/preferences-config";

/** Yalnızca arayüz tercih çerezleri okunup yazılabilir; oturum ve diğer çerezler bu action'lardan erişilemez. */
const ALLOWED_COOKIE_KEYS = new Set<string>([...Object.keys(PREFERENCE_REGISTRY), "sidebar_state"]);

export async function getValueFromCookie(key: string): Promise<string | undefined> {
  if (!ALLOWED_COOKIE_KEYS.has(key)) return undefined;
  const cookieStore = await cookies();
  return cookieStore.get(key)?.value;
}

export async function setValueToCookie(
  key: string,
  value: string,
  options: { path?: string; maxAge?: number } = {},
): Promise<void> {
  if (!ALLOWED_COOKIE_KEYS.has(key) || value.length > 200) return;
  const cookieStore = await cookies();
  cookieStore.set(key, value, {
    path: options.path ?? "/",
    maxAge: options.maxAge ?? 60 * 60 * 24 * 7, // default: 7 days
  });
}

export async function getPreference<K extends PreferenceKey>(key: K): Promise<PreferenceValueMap[K]> {
  const definition = PREFERENCE_REGISTRY[key];
  const persistence = getPreferencePersistence(key);

  if (persistence !== "client-cookie" && persistence !== "server-cookie") {
    return definition.defaultValue as PreferenceValueMap[K];
  }

  const cookieStore = await cookies();
  return parsePreference(key, cookieStore.get(key)?.value.trim());
}
