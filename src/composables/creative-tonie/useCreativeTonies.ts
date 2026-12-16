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
// the music sources whose tracks the user can add: their own files
const sources = ref<string[]>([]);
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

// edits and additions go to the server one at a time, each edit on the version
// the one before it got back, also after switching to another tonie; a failed
// edit drops the edits queued after it
let updates: Promise<void> = Promise.resolve();
let pendingUpdates = 0;
let lastUpdate = 0;
let updateRound = 0;
// the versions the queued requests got back, by tonie, while the queue runs
const updatedVersions = new Map<string, number>();
// the entries added while the queue runs, by tonie: an edit made before they
// showed keeps them
const addedEntries = new Map<string, CreativeTonieDraftEntry[]>();
// counts the answers of edits, additions, saves and discards, by tonie: a draft
// fetched before one of them came in is older than the one shown
const draftAnswers = new Map<string, number>();

function answered(tonieKey: string): void {
  draftAnswers.set(tonieKey, (draftAnswers.get(tonieKey) ?? 0) + 1);
}

/** Run `send` after the requests queued before it. */
function enqueue<T>(send: () => Promise<T>): Promise<T> {
  pendingUpdates += 1;
  const sent = updates.then(send).finally(() => {
    pendingUpdates -= 1;
    if (!pendingUpdates) {
      updatedVersions.clear();
      addedEntries.clear();
    }
  });
  updates = sent.then(
    () => undefined,
    () => undefined,
  );
  return sent;
}

/**
 * Load the tonies. A quiet load (after an event of the server) leaves the
 * refresh button alone.
 */
async function fetchTonies(refresh = false, quiet = false): Promise<void> {
  if (!quiet) loading.value = true;
  try {
    const result = await api.sendCommand<CreativeTonieList>(
      "creative_tonie/tonies",
      { refresh },
      { suppressGlobalError: viewers === 0 },
    );
    tonies.value = result.tonies;
    sources.value = result.sources;
    const known = result.tonies.some((t) => t.key === activeKey.value);
    if (!known) {
      // the selected tonie is gone: its draft goes with it
      draft.value = null;
      activeKey.value = result.active;
    }
  } finally {
    if (!quiet) loading.value = false;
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
  const seen = draftAnswers.get(key) ?? 0;
  const result = await fetchDraft(key);
  // a slower answer for a tonie the user has left since is dropped, and so is
  // one that would undo edits still on their way to the server or one older
  // than the answer to an edit
  const editing = pendingUpdates > 0 && draft.value?.tonie === key;
  const outdated = (draftAnswers.get(key) ?? 0) !== seen;
  if (activeKey.value === key && !editing && !outdated) draft.value = result;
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
  // changed until the server tells whether it is back to the tonie as it is
  draft.value = {
    ...current,
    entries,
    tempo: tempo ?? current.tempo,
    dirty: true,
  };
  const update: QueuedUpdate = {
    tonieKey: current.tonie,
    version: current.version,
    round: updateRound,
    number: ++lastUpdate,
    known: new Set(current.entries.map((entry) => entry.key)),
    entries,
    tempo,
  };
  return enqueue(() => sendUpdate(update));
}

interface QueuedUpdate {
  tonieKey: string;
  // the version of the draft the edit was made on
  version: number;
  round: number;
  number: number;
  // the entries of the draft the edit was made on
  known: Set<string>;
  entries: CreativeTonieDraftEntry[];
  tempo: number | undefined;
}

async function sendUpdate(update: QueuedUpdate): Promise<void> {
  const { tonieKey } = update;
  // an update before this one failed
  if (update.round !== updateRound) return;
  // tracks added after the edit was made, which it does not drop
  const added = (addedEntries.get(tonieKey) ?? []).filter(
    (entry) => !update.known.has(entry.key),
  );
  try {
    const result = await api.sendCommand<CreativeTonieDraft>(
      "creative_tonie/draft/update",
      {
        tonie_key: tonieKey,
        version: Math.max(update.version, updatedVersions.get(tonieKey) ?? 0),
        entries: [...update.entries, ...added].map(({ key, title }) => ({
          key,
          title,
        })),
        tempo: update.tempo,
      },
    );
    updatedVersions.set(tonieKey, result.version);
    answered(tonieKey);
    if (draft.value?.tonie !== tonieKey) return;
    // the draft already shows the updates still queued: only the version is taken
    draft.value =
      update.number === lastUpdate
        ? result
        : { ...draft.value, version: result.version };
  } catch {
    // the draft changed elsewhere in the meantime (the error shows already):
    // show what the server has, which also replaces the edits made meanwhile
    updateRound += 1;
    try {
      const result = await fetchDraft(tonieKey);
      if (activeKey.value === tonieKey) draft.value = result;
    } catch {
      // the connection is gone; its error shows already
    } finally {
      updateRound += 1;
    }
  }
}

/**
 * Add the tracks of media items to the end of the draft of a tonie, after the
 * edits queued before. Without a tonie they go to the last used one.
 */
async function addToDraft(
  uris: string[],
  options: { tonieKey?: string } = {},
): Promise<CreativeTonieDraft> {
  const number = ++lastUpdate;
  const result = await enqueue(() => sendAdd(uris, options.tonieKey));
  if (result.tonie === activeKey.value || !activeKey.value) {
    activeKey.value = result.tonie;
    const shown = draft.value;
    if (number === lastUpdate || shown?.tonie !== result.tonie) {
      draft.value = result;
    } else {
      // edits made meanwhile still show: the new tracks join them at the end
      draft.value = {
        ...shown,
        version: result.version,
        dirty: true,
        entries: [...shown.entries, ...newEntries(result)],
      };
    }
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

async function sendAdd(
  uris: string[],
  tonieKey: string | undefined,
): Promise<CreativeTonieDraft> {
  const result = await api.sendCommand<CreativeTonieDraft>(
    "creative_tonie/draft/add",
    { uris, tonie_key: tonieKey },
  );
  updatedVersions.set(result.tonie, result.version);
  answered(result.tonie);
  addedEntries.set(result.tonie, [
    ...(addedEntries.get(result.tonie) ?? []),
    ...newEntries(result),
  ]);
  return result;
}

/** The entries an addition put at the end of the draft. */
function newEntries(result: CreativeTonieDraft): CreativeTonieDraftEntry[] {
  return result.entries.slice(result.entries.length - (result.added ?? 0));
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

/**
 * Save the draft of the selected tonie as shown, once the queued edits are in.
 * When one of them was refused, the draft shown is the server's again and
 * nothing is saved.
 */
async function saveDraft(): Promise<void> {
  const key = activeKey.value;
  if (!key) return;
  const round = updateRound;
  const saved = await submit(key, "creative_tonie/save", () => {
    return round === updateRound;
  });
  if (saved) toast.success($t("providers.creative_tonie.toast.saving"));
  else toast.warning($t("providers.creative_tonie.toast.not_saved"));
}

/**
 * Send a save or discard once the queued requests are in, unless `go` says no
 * then. Returns whether it was sent.
 */
async function submit(
  key: string,
  command: string,
  go: () => boolean = () => true,
): Promise<boolean> {
  submitting.value = key;
  try {
    await updates;
    if (!go()) return false;
    const result = await api.sendCommand<CreativeTonieDraft>(command, {
      tonie_key: key,
    });
    answered(key);
    // a slow answer for a tonie the user has left since is dropped
    if (activeKey.value === key) draft.value = result;
    return true;
  } finally {
    submitting.value = null;
  }
}

function onProviderEvent(event: { data?: unknown }): void {
  const data = event.data as CreativeTonieEvent | undefined;
  if (data?.event !== "updated") return;
  void reloadQuietly(data.tonie).catch(() => undefined);
}

/** Take in a change the server announced, without the refresh button spinning. */
async function reloadQuietly(tonieKey: string | undefined): Promise<void> {
  await fetchTonies(false, true);
  // the draft only when the view shows that tonie
  const key = activeKey.value;
  if (viewers > 0 && key && (!tonieKey || tonieKey === key)) {
    await selectTonie(key);
  }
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
    sources,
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
