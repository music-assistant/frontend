<template>
  <SettingsFoldRow
    value="failures"
    :icon="ListX"
    :label="$t('settings.audio_analysis_failures.failed_tracks')"
    :description="
      $t('settings.audio_analysis_failures.failed_tracks_description')
    "
    :state="state"
    :warning="total > 0"
  >
    <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
      <p class="text-muted-foreground m-0 min-w-0 flex-[1_1_15rem] text-sm">
        {{ $t("settings.audio_analysis_failures.description") }}
      </p>
      <AlertDialog v-if="total > 0">
        <AlertDialogTrigger as-child>
          <Button variant="outline" size="sm" :disabled="clearingAll">
            {{ $t("settings.audio_analysis_failures.clear_all") }}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {{ $t("settings.audio_analysis_failures.clear_all_confirm") }}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {{
                $t("settings.audio_analysis_failures.clear_all_description", [
                  total,
                ])
              }}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{{ $t("cancel") }}</AlertDialogCancel>
            <AlertDialogAction @click="onClearAll">
              {{ $t("settings.audio_analysis_failures.clear_all") }}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>

    <div
      v-if="loading && total === 0"
      class="flex justify-center py-6"
      data-test="aa-failures-loading"
    >
      <Spinner class="size-5" />
    </div>

    <p
      v-else-if="error !== null && total === 0"
      class="text-destructive text-sm"
      data-test="aa-failures-error"
    >
      {{ $t("settings.audio_analysis_failures.load_error") }}
    </p>

    <p
      v-else-if="total === 0"
      class="text-muted-foreground text-sm"
      data-test="aa-failures-empty"
    >
      {{ $t("settings.audio_analysis_failures.none") }}
    </p>

    <!-- the table's own width picks the layout: columns from @4xl, else module,
         reason and retry stack under the item -->
    <div v-else class="@container overflow-hidden rounded-lg border">
      <Table class="table-fixed border-collapse">
        <TableHeader class="bg-muted @max-4xl:hidden">
          <TableRow>
            <!-- the first column lines up with the pagination bar -->
            <TableHead class="pl-6">
              {{ $t("settings.audio_analysis_failures.col_item") }}
            </TableHead>
            <TableHead class="w-[18%]">
              {{ $t("settings.audio_analysis_failures.col_module") }}
            </TableHead>
            <TableHead class="w-[22%]">
              {{ $t("settings.audio_analysis_failures.col_reason") }}
            </TableHead>
            <TableHead class="w-44">
              {{ $t("settings.audio_analysis_failures.col_retry") }}
            </TableHead>
            <TableHead :class="ACTIONS_CELL_CLASS">
              <span class="sr-only">
                {{ $t("settings.audio_analysis_failures.col_actions") }}
              </span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow
            v-for="row in pageRows"
            :key="rowId(row)"
            data-test="aa-failure-row"
          >
            <TableCell class="pl-6 align-top whitespace-normal @max-4xl:py-3">
              <div class="line-clamp-2 wrap-anywhere">
                <span class="font-medium">{{ title(row) }}</span>
                <span v-if="row.artist" class="text-muted-foreground">
                  ·&nbsp;{{ row.artist }}</span
                >
              </div>
              <div class="text-muted-foreground mt-0.5 text-xs wrap-anywhere">
                {{ api.getProviderName(row.provider) }} ·
                <StoragePath :path="row.itemId" />
              </div>
              <div class="mt-1.5 @4xl:hidden">
                <div class="wrap-anywhere">
                  {{ moduleName(row) }}
                  <span class="text-muted-foreground"
                    >·&nbsp;{{ row.reason }}</span
                  >
                </div>
                <Badge
                  :variant="retryVariant(row)"
                  :class="BADGE_CLASS"
                  :title="retryLabel(row)"
                  class="mt-1.5"
                >
                  <span class="truncate">{{ retryLabel(row) }}</span>
                </Badge>
              </div>
            </TableCell>
            <TableCell class="align-top whitespace-normal @max-4xl:hidden">
              {{ moduleName(row) }}
            </TableCell>
            <TableCell
              class="text-muted-foreground align-top whitespace-normal wrap-anywhere @max-4xl:hidden"
            >
              {{ row.reason }}
            </TableCell>
            <TableCell class="align-top @max-4xl:hidden">
              <Badge
                :variant="retryVariant(row)"
                :class="BADGE_CLASS"
                :title="retryLabel(row)"
              >
                <span class="truncate">{{ retryLabel(row) }}</span>
              </Badge>
            </TableCell>
            <TableCell
              :class="ACTIONS_CELL_CLASS"
              class="align-top @max-4xl:py-3 @max-4xl:pr-1 @max-4xl:pl-0"
            >
              <!-- a finger needs the bigger target while the rows stack; the
                   negative margins keep the icon on the first line -->
              <Button
                variant="ghost"
                size="icon-sm"
                class="-my-1.5 @max-4xl:-my-3 @max-4xl:size-11"
                :disabled="pendingKey === rowId(row)"
                :aria-label="clearLabel(row)"
                :title="clearLabel(row)"
                @click="onClearOne(row)"
              >
                <Spinner v-if="pendingKey === rowId(row)" class="size-3.5" />
                <Trash2 v-else class="size-3.5" />
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>

      <TablePagination
        v-if="pageCount > 1"
        :info="$t('settings.audio_analysis_failures.count', [total])"
        :page="page"
        :total-pages="pageCount"
        :has-next-page="hasNextPage"
        @prev="prev"
        @next="next"
      />
    </div>
  </SettingsFoldRow>
</template>

<script setup lang="ts">
import {
  classifyRetry,
  rowId,
  useAudioAnalysisFailures,
  type FailureRow,
} from "@/composables/audio-analysis/useAudioAnalysisFailures";
import { serverNow } from "@/composables/useServerTime";
import { failureTitle } from "@/helpers/audio_analysis_failures";
import { formatRelativeTime } from "@/helpers/utils";
import { $t } from "@/plugins/i18n";
import { api } from "@/plugins/api";
import SettingsFoldRow from "@/components/settings/SettingsFoldRow.vue";
import StoragePath from "@/components/settings/storage/StoragePath.vue";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { ListX, Trash2 } from "@lucide/vue";
import { computed, onMounted, ref, watch } from "vue";
import { toast } from "vue-sonner";

/**
 * The tracks the audio analysis failed on, as a row of a `SettingsFoldRows`
 * card, where they can be cleared to be analyzed again.
 */
const {
  pageRows,
  total,
  page,
  pageCount,
  hasNextPage,
  loading,
  loaded,
  error,
  refresh,
  next,
  prev,
  clearOne,
  clearAll,
} = useAudioAnalysisFailures();

// table-fixed takes the widths from the first row, which is a body row while
// the header is hidden
const ACTIONS_CELL_CLASS = "w-12 text-right";
// a long translated label truncates rather than spill out of its column
const BADGE_CLASS = "max-w-full tabular-nums";

const pendingKey = ref<string | null>(null);
const clearingAll = ref(false);

// nothing until the failures are known
const state = computed(() => {
  if (!loaded.value) return undefined;
  return total.value > 0
    ? String(total.value)
    : $t("settings.audio_analysis_failures.state_none");
});

function title(row: FailureRow): string {
  return failureTitle(row.name, row.itemId);
}

function moduleName(row: FailureRow): string {
  return api.getProviderName(row.aaDomain);
}

function clearLabel(row: FailureRow): string {
  return $t("settings.audio_analysis_failures.clear_one", [
    title(row),
    moduleName(row),
  ]);
}

function retryVariant(row: FailureRow): "warning" | "secondary" | "outline" {
  const status = classifyRetry(row.nextRetry, Math.floor(serverNow()));
  if (status.kind === "blocked") return "warning";
  if (status.kind === "eligible") return "secondary";
  return "outline";
}

function retryLabel(row: FailureRow): string {
  const status = classifyRetry(row.nextRetry, Math.floor(serverNow()));
  if (status.kind === "blocked")
    return $t("settings.audio_analysis_failures.retry_blocked");
  if (status.kind === "eligible")
    return $t("settings.audio_analysis_failures.retry_eligible");
  return $t("settings.audio_analysis_failures.retry_in", [
    formatRelativeTime(status.seconds),
  ]);
}

async function onClearOne(row: FailureRow): Promise<void> {
  pendingKey.value = rowId(row);
  try {
    await clearOne(row);
    toast.success($t("settings.audio_analysis_failures.cleared_one"));
  } catch (err) {
    console.error("Failed to clear audio analysis failure:", err);
    toast.error($t("settings.audio_analysis_failures.clear_error"));
  } finally {
    pendingKey.value = null;
  }
}

async function onClearAll(): Promise<void> {
  clearingAll.value = true;
  try {
    const count = await clearAll();
    toast.success($t("settings.audio_analysis_failures.cleared_many", [count]));
  } catch (err) {
    console.error("Failed to clear audio analysis failures:", err);
    toast.error($t("settings.audio_analysis_failures.clear_error"));
  } finally {
    clearingAll.value = false;
  }
}

onMounted(() => {
  refresh();
});

// `api.providers` is a reactive object mutated in place (never reassigned), so
// watch a derived primitive: the set of providers changing is what matters for
// re-resolving track names that couldn't be looked up before a provider was up.
watch(
  () => Object.keys(api.providers).length,
  () => {
    refresh();
  },
);
</script>
