import {
  inject,
  onScopeDispose,
  provide,
  ref,
  watch,
  type InjectionKey,
  type Ref,
} from "vue";

const settingsPageTitleKey: InjectionKey<Ref<string>> = Symbol(
  "settings-page-title",
);

/**
 * Opens the channel through which the settings page on screen names itself, and
 * hands it back. Empty while the page leaves its name to the layout.
 */
export function provideSettingsPageTitle(): Ref<string> {
  const title = ref("");
  provide(settingsPageTitleKey, title);
  return title;
}

/**
 * Publishes the title of the calling settings page while it is mounted, for a
 * page whose title follows what it shows. A page mounted outside the settings
 * layout publishes to nobody.
 */
export function useSettingsPageTitle(title: Ref<string>): void {
  const published = inject(settingsPageTitleKey, undefined);
  if (!published) return;
  watch(title, (value) => (published.value = value), { immediate: true });
  onScopeDispose(() => (published.value = ""));
}
