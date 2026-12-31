import {
  HASS_CONTROL_KEYS,
  isHassControlPickerEntry,
  type ConfigEntryUI,
} from "@/helpers/config_entry_ui";
import { HASS_DOMAIN } from "@/helpers/home_assistant";
import {
  ConfigEntryType,
  type ConfigValueOption,
  type ConfigValueType,
} from "@/plugins/api/interfaces";

/** The control a config entry is rendered with. */
export type ConfigFieldKind =
  | "divider"
  | "label"
  | "alert"
  | "image"
  | "action"
  | "hass_control_picker"
  | "hass_controls"
  | "boolean"
  | "slider"
  | "secret"
  | "pairing_code"
  | "folder"
  | "expanded_options"
  | "select"
  | "number"
  | "icon"
  | "string_list"
  | "text_area"
  | "text";

// the format of a string entry that is shown as a text area
const MULTILINE_FORMAT = "multiline";

const isNumberType = (type: ConfigEntryUI["type"]) =>
  type === ConfigEntryType.INTEGER || type === ConfigEntryType.FLOAT;

/**
 * Picks the control for `entry`. The order matters: an entry can match several
 * kinds, and the first one wins.
 *
 * @param providerDomain The domain of the provider the config belongs to, absent
 *   for player and core configs.
 */
export const configFieldKind = (
  entry: ConfigEntryUI,
  providerDomain?: string,
): ConfigFieldKind => {
  const { type } = entry;
  if (type === ConfigEntryType.DIVIDER) return "divider";
  if (type === ConfigEntryType.LABEL) return "label";
  if (type === ConfigEntryType.ALERT) return "alert";
  if (type === ConfigEntryType.IMAGE) return "image";
  if (type === ConfigEntryType.ACTION || (entry.action && !entry.value)) {
    return "action";
  }
  if (isHassControlPickerEntry(entry)) return "hass_control_picker";
  // only the Home Assistant provider's own control lists get the entity picker
  if (providerDomain === HASS_DOMAIN && HASS_CONTROL_KEYS.has(entry.key)) {
    return "hass_controls";
  }
  if (type === ConfigEntryType.BOOLEAN) return "boolean";
  if (isNumberType(type) && entry.range?.length === 2) return "slider";
  if (type === ConfigEntryType.SECURE_STRING) return "secret";
  if (type === ConfigEntryType.PAIRING_CODE) return "pairing_code";
  if (type === ConfigEntryType.FOLDER) return "folder";
  if (entry.options.length > 0) {
    return entry.expanded_options && !entry.multi_value
      ? "expanded_options"
      : "select";
  }
  if (isNumberType(type)) return "number";
  if (type === ConfigEntryType.ICON) return "icon";
  if (type === ConfigEntryType.STRING && entry.multi_value) {
    return "string_list";
  }
  if (type === ConfigEntryType.STRING && entry.format === MULTILINE_FORMAT) {
    return "text_area";
  }
  return "text";
};

const LABELLED_KINDS: ReadonlySet<ConfigFieldKind> = new Set([
  "hass_controls",
  "boolean",
  "slider",
  "secret",
  "pairing_code",
  "folder",
  "expanded_options",
  "select",
  "number",
  "string_list",
  "text_area",
  "text",
]);

// kinds that only show something and have no control of their own
export const CONTROLLESS_KINDS: ReadonlySet<ConfigFieldKind> = new Set([
  "divider",
  "label",
  "alert",
  "image",
]);

/**
 * Whether the control of an entry shown as `kind` writes the label of the entry
 * out as text of its own, which a tag can follow. An action has it on its
 * button and an icon picker inside its field; a field without a label has
 * nothing to follow.
 */
export const showsLabelText = (
  entry: Pick<ConfigEntryUI, "label" | "key">,
  kind: ConfigFieldKind,
): boolean => LABELLED_KINDS.has(kind) && !!(entry.label ?? entry.key);

// kinds that check their value, and show below the control why it is invalid
export const VALIDATED_KINDS: ReadonlySet<ConfigFieldKind> = new Set([
  "select",
  "secret",
  "number",
  "string_list",
  "text_area",
  "text",
]);

/**
 * Whether a required entry shown as `kind` has no value to save. Only the kinds
 * that check their value take part; the others always count as filled in.
 *
 * A dropdown is empty without a value. A typed value is also empty as an empty
 * string, while 0 and an empty list count as values.
 */
export const isRequiredValueMissing = (
  entry: Pick<ConfigEntryUI, "required" | "value">,
  kind: ConfigFieldKind,
): boolean => {
  if (!entry.required || !VALIDATED_KINDS.has(kind)) return false;
  const { value } = entry;
  if (value === null || value === undefined) return true;
  return kind !== "select" && value === "";
};

/**
 * Whether the dropdown of a single-value entry leaves nothing to pick: only one
 * of its options is enabled, and the entry holds it. An unset value counts as
 * the default.
 */
export const hasNoOtherChoice = (
  entry: Pick<
    ConfigEntryUI,
    | "options"
    | "value"
    | "default_value"
    | "multi_value"
    | "expanded_options"
    | "category"
  >,
): boolean => {
  // option buttons stay pressable: in a setup flow, pressing one can submit the step
  if (entry.multi_value || entry.expanded_options) return false;
  // a player control stays open: its list shows which other controls could be set up
  if (entry.category === "player_controls") return false;
  const enabled = entry.options.filter((option) => !option.disabled);
  return (
    enabled.length === 1 &&
    enabled[0].value === (entry.value ?? entry.default_value)
  );
};

/**
 * Why an entry with no other choice (see `hasNoOtherChoice`) holds its value:
 * the reason all of its unavailable options share, or undefined when they give
 * different reasons or none.
 */
export const fixedChoiceReason = (
  entry: Parameters<typeof hasNoOtherChoice>[0],
): string | undefined => {
  if (!hasNoOtherChoice(entry)) return undefined;
  const reasons = new Set(
    entry.options
      .filter((option) => option.disabled)
      .map((option) => option.disabled_reason),
  );
  const [reason] = reasons;
  return reasons.size === 1 && reason ? reason : undefined;
};

/**
 * The options of a dropdown or option list. On an entry that can be changed,
 * the option holding the default is marked as such. A value the options do not
 * list yet, such as a player control registered moments ago, is offered as an
 * option of its own so the control does not show up blank.
 *
 * @param defaultSuffix The text put after the title of the default option.
 */
export const configFieldOptions = (
  entry: Pick<
    ConfigEntryUI,
    | "options"
    | "value"
    | "default_value"
    | "read_only"
    | "multi_value"
    | "expanded_options"
    | "category"
  >,
  defaultSuffix: string,
): ConfigValueOption[] => {
  const options: ConfigValueOption[] = entry.options.map((option) => ({
    // option titles are resolved server-side for the connection locale
    title: option.title?.toString() || option.value?.toString() || "",
    value: option.value,
    disabled: option.disabled,
    disabled_reason: option.disabled_reason,
    description: option.description,
  }));
  const marksDefault = !entry.read_only && !hasNoOtherChoice(entry);
  for (const option of options) {
    if (marksDefault && option.value == entry.default_value) {
      option.title += ` [${defaultSuffix}]`;
    }
  }
  const listed = new Set<ConfigValueType>(options.map((o) => o.value));
  const values = Array.isArray(entry.value) ? entry.value : [entry.value];
  for (const value of values) {
    if (value === null || value === undefined || listed.has(value)) continue;
    listed.add(value);
    options.push({ title: value.toString(), value });
  }
  return options;
};

/**
 * The first enabled option whose title starts with `prefix`, ignoring case: what
 * typing on a closed dropdown picks.
 */
export const findOptionByPrefix = (
  options: ConfigValueOption[],
  prefix: string,
): ConfigValueOption | undefined => {
  const lower = prefix.toLowerCase();
  return options.find(
    (option) =>
      !option.disabled && option.title?.toLowerCase().startsWith(lower),
  );
};
