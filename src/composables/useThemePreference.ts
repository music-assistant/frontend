import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";
import { setStatusBarThemeColor } from "./useStatusBarColor";
import { useColorMode } from "@vueuse/core";
import { computed, readonly, ref } from "vue";

const THEME_STORAGE_KEY = "frontend.settings.theme";
const GUEST_THEME_STORAGE_KEY = "frontend.settings.guest_theme";

// shared, so the app and the guest page never hold different choices
const themePreference = ref<ThemePreference>("auto");

// starts dark, until a preference is applied
const currentTheme = ref<"light" | "dark">("dark");
export const isDark = computed(() => currentTheme.value === "dark");

export const THEME_PREFERENCES = ["auto", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export function isThemePreference(value: unknown): value is ThemePreference {
  return THEME_PREFERENCES.includes(value as ThemePreference);
}

/**
 * The theme the user has chosen, the one the app shows: the account's
 * preference, or this browser's choice in a guest session.
 */
export function getThemePreference(): ThemePreference {
  const preference = authManager.isGuestAccessSession()
    ? localStorage.getItem(GUEST_THEME_STORAGE_KEY)
    : store.currentUser?.preferences?.theme ||
      localStorage.getItem(THEME_STORAGE_KEY);
  return isThemePreference(preference) ? preference : "auto";
}

export function useThemePreference() {
  applyThemePreference();
  useColorMode<"light" | "dark">({
    storageRef: themePreference,
    onChanged(theme, setPageTheme) {
      setPageTheme(theme);
      currentTheme.value = theme;
      // read after the switch, as each theme has its own background
      setStatusBarThemeColor(
        getComputedStyle(document.documentElement).getPropertyValue(
          "--background",
        ),
      );
    },
  });

  function applyThemePreference(): void {
    themePreference.value = getThemePreference();
  }

  function setGuestThemePreference(preference: ThemePreference): void {
    localStorage.setItem(GUEST_THEME_STORAGE_KEY, preference);
    themePreference.value = preference;
  }

  return {
    themePreference: readonly(themePreference),
    applyThemePreference,
    setGuestThemePreference,
  };
}
