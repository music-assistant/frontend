import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";
import { setStatusBarThemeColor } from "./useStatusBarColor";
import { useColorMode } from "@vueuse/core";
import { computed, readonly, ref } from "vue";
import { useTheme } from "vuetify";

const THEME_STORAGE_KEY = "frontend.settings.theme";
const GUEST_THEME_STORAGE_KEY = "frontend.settings.guest_theme";

// While the preference is "auto", the OS scheme can change during the session
// (e.g. macOS switching appearance at sunset). The tailwind side (useColorMode)
// follows that on its own, but Vuetify resolves the theme once at apply time —
// so keep a single module-level listener that re-applies the Vuetify theme.
let systemSchemeQuery: MediaQueryList | undefined;
let systemSchemeListener: (() => void) | undefined;

// starts dark like Vuetify's default theme, until a preference is applied
const currentTheme = ref<"light" | "dark">("dark");
export const isDark = computed(() => currentTheme.value === "dark");

export const THEME_PREFERENCES = ["auto", "light", "dark", "black"] as const;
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
  const theme = useTheme();
  const initialThemePreference = getThemePreference();
  // useColorMode only knows light and dark, so black starts it in dark
  const colorMode = useColorMode({
    initialValue:
      initialThemePreference === "black" ? "dark" : initialThemePreference,
    storageKey: null,
  });
  const themePreference = ref(initialThemePreference);

  function applyThemePreference(): void {
    applyTheme(getThemePreference());
  }

  function setGuestThemePreference(preference: ThemePreference): void {
    localStorage.setItem(GUEST_THEME_STORAGE_KEY, preference);
    applyTheme(preference);
  }

  return {
    themePreference: readonly(themePreference),
    applyThemePreference,
    setGuestThemePreference,
  };

  function applyTheme(preference: ThemePreference): void {
    const resolvedTheme =
      preference === "dark" ||
      preference === "black" ||
      (preference === "auto" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches)
        ? "dark"
        : "light";

    themePreference.value = preference;
    applyResolvedTheme(resolvedTheme, preference === "black");
    colorMode.value = preference === "auto" ? "auto" : resolvedTheme;
    syncVuetifyToSystemScheme(preference);
  }

  // Black is the dark theme on a true black background, for OLED screens:
  // everything that looks at light or dark keeps seeing dark.
  function applyResolvedTheme(value: "light" | "dark", black = false): void {
    const vuetifyTheme = black ? "black" : value;
    currentTheme.value = value;
    document.documentElement.classList.toggle("black", black);
    theme.change(vuetifyTheme);
    setStatusBarThemeColor(theme.themes.value[vuetifyTheme].colors.background);
  }

  function syncVuetifyToSystemScheme(preference: ThemePreference): void {
    if (preference === "auto") {
      if (!systemSchemeListener && typeof window.matchMedia === "function") {
        systemSchemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
        systemSchemeListener = () => {
          applyResolvedTheme(systemSchemeQuery!.matches ? "dark" : "light");
        };
        systemSchemeQuery.addEventListener("change", systemSchemeListener);
      }
    } else if (systemSchemeQuery && systemSchemeListener) {
      systemSchemeQuery.removeEventListener("change", systemSchemeListener);
      systemSchemeQuery = undefined;
      systemSchemeListener = undefined;
    }
  }
}
