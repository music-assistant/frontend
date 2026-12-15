import { CREATIVE_TONIE_DOMAIN } from "@/helpers/creative_tonie";
import api from "@/plugins/api";
import {
  EventType,
  type CreativeTonie,
  type CreativeTonieDraft,
  type CreativeTonieDraftEntry,
  type CreativeTonieEvent,
  type CreativeTonieList,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed, ref } from "vue";
import { toast } from "vue-sonner";

const tonies = ref<CreativeTonie[]>([]);
const activeKey = ref<string | null>(null);
const draft = ref<CreativeTonieDraft | null>(null);
const loading = ref(false);

const activeTonie = computed(() =>
  tonies.value.find((tonie) => tonie.key === activeKey.value),
);

let unsubscribe: (() => void) | undefined;
let subscribers = 0;

async function loadTonies(refresh = false): Promise<void> {
  loading.value = true;
  try {
    const result = await api.sendCommand<CreativeTonieList>(
      "creative_tonie/tonies",
      { refresh },
    );
    tonies.value = result.tonies;
    const known = result.tonies.some((t) => t.key === activeKey.value);
    if (!known) activeKey.value = result.active;
  } finally {
    loading.value = false;
  }
  if (activeKey.value) await selectTonie(activeKey.value);
}

async function selectTonie(key: string): Promise<void> {
  activeKey.value = key;
  const result = await api.sendCommand<CreativeTonieDraft>(
    "creative_tonie/draft",
    { tonie_key: key },
  );
  // a slower answer for a tonie the user has left since is dropped
  if (activeKey.value === key) draft.value = result;
}

/**
 * Store the entries of the draft in their new order and with their new titles,
 * and the tempo of its new tracks when given.
 */
async function updateDraft(
  entries: CreativeTonieDraftEntry[],
  tempo?: number,
): Promise<void> {
  const current = draft.value;
  if (!current) return;
  // shown at once; the answer of the server replaces it
  draft.value = { ...current, entries, tempo: tempo ?? current.tempo };
  try {
    draft.value = await api.sendCommand<CreativeTonieDraft>(
      "creative_tonie/draft/update",
      {
        tonie_key: current.tonie,
        version: current.version,
        entries: entries.map(({ key, title }) => ({ key, title })),
        tempo,
      },
    );
  } catch {
    // the draft changed elsewhere in the meantime: show what the server has
    await selectTonie(current.tonie);
  }
}

/**
 * Add the tracks of media items to the draft of a tonie, at `index` or at the
 * end. Without a tonie they go to the last used one.
 */
async function addToDraft(
  uris: string[],
  options: { tonieKey?: string; index?: number } = {},
): Promise<CreativeTonieDraft> {
  const result = await api.sendCommand<CreativeTonieDraft>(
    "creative_tonie/draft/add",
    { uris, tonie_key: options.tonieKey, index: options.index },
  );
  if (result.tonie === activeKey.value || !activeKey.value) {
    activeKey.value = result.tonie;
    draft.value = result;
  }
  const name =
    tonies.value.find((tonie) => tonie.key === result.tonie)?.name ?? "";
  toast.success(
    $t("providers.creative_tonie.toast.added", [result.added ?? 0, name]),
  );
  if (result.skipped) {
    toast.warning(
      $t("providers.creative_tonie.toast.skipped", [result.skipped]),
    );
  }
  return result;
}

/** Play the new tracks of the draft `tempo` times as fast, keeping their pitch. */
async function setTempo(tempo: number): Promise<void> {
  if (!draft.value) return;
  await updateDraft(draft.value.entries, tempo);
}

async function discardDraft(): Promise<void> {
  if (!activeKey.value) return;
  draft.value = await api.sendCommand<CreativeTonieDraft>(
    "creative_tonie/draft/discard",
    { tonie_key: activeKey.value },
  );
  toast.success($t("providers.creative_tonie.toast.discarded"));
}

async function saveDraft(): Promise<void> {
  if (!activeKey.value) return;
  draft.value = await api.sendCommand<CreativeTonieDraft>(
    "creative_tonie/save",
    { tonie_key: activeKey.value },
  );
  toast.success($t("providers.creative_tonie.toast.saving"));
}

function onProviderEvent(event: { data?: unknown }): void {
  const data = event.data as CreativeTonieEvent | undefined;
  if (data?.event !== "updated") return;
  void loadTonies().catch(() => undefined);
}

/** Follow the changes the server announces, while a view uses the state. */
function watchServer(): () => void {
  subscribers += 1;
  unsubscribe ??= api.subscribe(
    EventType.PROVIDER_EVENT,
    onProviderEvent,
    CREATIVE_TONIE_DOMAIN,
  );
  return () => {
    subscribers -= 1;
    if (subscribers === 0) {
      unsubscribe?.();
      unsubscribe = undefined;
    }
  };
}

/** The Creative Tonies of the account and the draft of the selected one. */
export function useCreativeTonies() {
  return {
    tonies,
    activeKey,
    activeTonie,
    draft,
    loading,
    loadTonies,
    selectTonie,
    updateDraft,
    setTempo,
    addToDraft,
    discardDraft,
    saveDraft,
    watchServer,
  };
}
