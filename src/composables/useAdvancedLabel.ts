import { inject, provide, ref, type InjectionKey, type Ref } from "vue";

const advancedLabelKey: InjectionKey<Ref<boolean>> = Symbol("advanced-label");

/**
 * Tells the field of a config entry whether to show the Advanced tag beside
 * its label.
 */
export function provideAdvancedLabel(advanced: Ref<boolean>): void {
  provide(advancedLabelKey, advanced);
}

/**
 * Whether the label of the config field this is used in gets the Advanced
 * tag. Never for a field outside the row of a config entry.
 */
export function useAdvancedLabel(): Ref<boolean> {
  return inject(advancedLabelKey, ref(false));
}
