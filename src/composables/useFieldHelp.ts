import {
  computed,
  inject,
  provide,
  ref,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from "vue";

/** The explanation of a config entry, written out beside its control. */
export interface FieldHelp {
  // the id the text gets, for the aria-describedby of the control
  id: string;
  description?: string;
  link?: string;
}

const fieldHelpKey: InjectionKey<Ref<FieldHelp | undefined>> =
  Symbol("field-help");

/** Hands the field of a config entry the help to write out, if any. */
export function provideFieldHelp(help: Ref<FieldHelp | undefined>): void {
  provide(fieldHelpKey, help);
}

/**
 * The help the config field this is used in writes out. Never any for a field
 * outside the row of a config entry, or in a row with a help button.
 */
export function useFieldHelp(): Ref<FieldHelp | undefined> {
  return inject(fieldHelpKey, ref(undefined));
}

/**
 * The aria-describedby of a config field's control: its help, where that is
 * written out, and the other texts that describe it.
 *
 * @param otherIds The ids of those other texts; an empty one is left out.
 */
export function useDescribedBy(
  otherIds: () => (string | undefined)[] = () => [],
): ComputedRef<string | undefined> {
  const help = useFieldHelp();
  return computed(
    () =>
      [help.value?.id, ...otherIds()].filter(Boolean).join(" ") || undefined,
  );
}
