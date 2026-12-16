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
// the tonie whose save or discard is on its way to the server: no edits meanwhile
const submitting = ref<string | null>(null);

const activeTonie = computed(() =>
  tonies.value.find((tonie) => tonie.key === activeKey.value),
);

let unsubscribe: (() => void) | undefined;
// the open views, which also follow the draft of the selected tonie
let viewers = 0;
// set once the context menu needed the tonies: the list is kept current from then on
let listFollowed: Promise<void> | undefined;

// edits of the draft go to the server one at a time, each on the version the one
// before it got back, also after switching to another tonie; a failed one drops
// those queued after it
let updates: Promise<void> = Promise.resolve();
let pendingUpdates = 0;
let lastUpdate = 0;
let updateRound = 0;
// the versions the queued edits got back, by tonie, while the queue runs
const updatedVersions = new Map<string, number>();

async function fetchTonies(refresh = false): Promise<void> {
  loading.value = true;
  try {
    const result = await api.sendCommand<CreativeTonieList>(
      "creative_tonie/tonies",
      { refresh },
      { suppressGlobalError: viewers === 0 },
    );
    tonies.value = result.tonies;
    const known = result.tonies.some((t) => t.key === activeKey.value);
    if (!known) activeKey.value = result.active;
  } finally {
    loading.value = false;
  }
}

async function loadTonies(refresh = false): Promise<void> {
  await fetchTonies(refresh);
  if (activeKey.value) await selectTonie(activeKey.value);
}

/**
 * Load the tonies once and keep the list current from then on, for the context
 * menu, which should not ask the server each time it opens.
 */
function followTonies(): Promise<void> {
  if (!listFollowed) {
    subscribe();
    listFollowed = fetchTonies().catch((error: unknown) => {
      listFollowed = undefined;
      throw error;
    });
  }
  return listFollowed;
}

async function selectTonie(key: string): Promise<void> {
  if (activeKey.value !== key) {
    // the draft of the tonie left behind is neither shown nor edited meanwhile
    draft.value = null;
    activeKey.value = key;
  }
  const result = await fetchDraft(key);
  // a slower answer for a tonie the user has left since is dropped, and so is
  // one that would undo edits still on their way to the server
  const editing = pendingUpdates > 0 && draft.value?.tonie === key;
  if (activeKey.value === key && !editing) draft.value = result;
}

function fetchDraft(key: string): Promise<CreativeTonieDraft> {
  return api.sendCommand<CreativeTonieDraft>("creative_tonie/draft", {
    tonie_key: key,
  });
}

/**
 * Store the entries of the draft in their new order and with their new titles,
 * and the tempo of its new tracks when given. The change shows at once; quick
 * changes in a row are sent one after the other.
 */
function updateDraft(
  entries: CreativeTonieDraftEntry[],
  tempo?: number,
): Promise<void> {
  const current = draft.value;
  if (!current || submitting.value === current.tonie) return Promise.resolve();
  draft.value = { ...current, entries, tempo: tempo ?? current.tempo };
  pendingUpdates += 1;
  const update: QueuedUpdate = {
    tonieKey: current.tonie,
    version: current.version,
    round: updateRound,
    number: ++lastUpdate,
    entries,
    tempo,
  };
  const sent = updates
    .then(() => sendUpdate(update))
    .finally(() => {
      pendingUpdates -= 1;
      if (!pendingUpdates) updatedVersions.clear();
    });
  updates = sent.catch(() => undefined);
  return sent;
}

interface QueuedUpdate {
  tonieKey: string;
  // the version of the draft the edit was made on
  version: number;
  round: number;
  number: number;
  entries: CreativeTonieDraftEntry[];
  tempo: number | undefined;
}

async function sendUpdate(update: QueuedUpdate): Promise<void> {
  const { tonieKey } = update;
  // an update before this one failed
  if (update.round !== updateRound) return;
  try {
    const result = await api.sendCommand<CreativeTonieDraft>(
      "creative_tonie/draft/update",
      {
        tonie_key: tonieKey,
        version: Math.max(update.version, updatedVersions.get(tonieKey) ?? 0),
        entries: update.entries.map(({ key, title }) => ({ key, title })),
        tempo: update.tempo,
      },
    );
    updatedVersions.set(tonieKey, result.version);
    if (draft.value?.tonie !== tonieKey) return;
    // the draft already shows the updates still queued: only the version is taken
    draft.value =
      update.number === lastUpdate
        ? result
        : { ...draft.value, version: result.version };
  } catch {
    // the draft changed elsewhere in the meantime: show what the server has
    updateRound += 1;
    const result = await fetchDraft(tonieKey);
    if (activeKey.value === tonieKey) draft.value = result;
  }
}

/**
 * Add the tracks of media items to the end of the draft of a tonie. Without a
 * tonie they go to the last used one.
 */
async function addToDraft(
  uris: string[],
  options: { tonieKey?: string } = {},
): Promise<CreativeTonieDraft> {
  const result = await api.sendCommand<CreativeTonieDraft>(
    "creative_tonie/draft/add",
    { uris, tonie_key: options.tonieKey },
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

/** Drop the changes of the draft of the selected tonie, also those still queued. */
async function discardDraft(): Promise<void> {
  const key = activeKey.value;
  if (!key) return;
  updateRound += 1;
  await submit(key, "creative_tonie/draft/discard");
  toast.success($t("providers.creative_tonie.toast.discarded"));
}

/** Save the draft of the selected tonie as shown, once the queued edits are in. */
async function saveDraft(): Promise<void> {
  const key = activeKey.value;
  if (!key) return;
  await submit(key, "creative_tonie/save");
  toast.success($t("providers.creative_tonie.toast.saving"));
}

async function submit(key: string, command: string): Promise<void> {
  submitting.value = key;
  try {
    await updates;
    const result = await api.sendCommand<CreativeTonieDraft>(command, {
      tonie_key: key,
    });
    // a slow answer for a tonie the user has left since is dropped
    if (activeKey.value === key) draft.value = result;
  } finally {
    submitting.value = null;
  }
}

function onProviderEvent(event: { data?: unknown }): void {
  const data = event.data as CreativeTonieEvent | undefined;
  if (data?.event !== "updated") return;
  const reload = viewers > 0 ? loadTonies() : fetchTonies();
  void reload.catch(() => undefined);
}

function subscribe(): void {
  unsubscribe ??= api.subscribe(
    EventType.PROVIDER_EVENT,
    onProviderEvent,
    CREATIVE_TONIE_DOMAIN,
  );
}

/** Follow the changes the server announces, while a view uses the state. */
function watchServer(): () => void {
  viewers += 1;
  subscribe();
  return () => {
    viewers -= 1;
    if (viewers === 0 && !listFollowed) {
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
    submitting,
    loadTonies,
    followTonies,
    selectTonie,
    updateDraft,
    setTempo,
    addToDraft,
    discardDraft,
    saveDraft,
    watchServer,
  };
}
