<template>
  <SettingsFoldRow
    value="failures"
    :icon="TriangleAlert"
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

    <div v-else class="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader class="bg-muted">
          <TableRow>
            <TableHead>
              {{ $t("settings.audio_analysis_failures.col_item") }}
            </TableHead>
            <TableHead class="max-sm:hidden">
              {{ $t("settings.audio_analysis_failures.col_reason") }}
            </TableHead>
            <TableHead class="max-sm:hidden">
              {{ $t("settings.audio_analysis_failures.col_retry") }}
            </TableHead>
            <TableHead class="w-0 text-right">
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
            <!-- a phone has no room for the reason and retry columns, so both
                 go under the item -->
            <TableCell class="max-sm:whitespace-normal max-sm:wrap-anywhere">
              <div class="font-medium">{{ row.name }}</div>
              <div class="text-muted-foreground font-mono text-xs">
                <span v-if="row.artist">{{ row.artist }} · </span>
                {{ row.provider }} · {{ row.itemId }}
              </div>
              <div class="mt-1 flex flex-wrap items-center gap-2 sm:hidden">
                <span class="text-muted-foreground">{{ row.reason }}</span>
                <Badge :variant="retryVariant(row)" class="tabular-nums">
                  {{ retryLabel(row) }}
                </Badge>
              </div>
            </TableCell>
            <TableCell class="text-muted-foreground max-sm:hidden">{{
              row.reason
            }}</TableCell>
            <TableCell class="max-sm:hidden">
              <Badge :variant="retryVariant(row)" class="tabular-nums">
                {{ retryLabel(row) }}
              </Badge>
            </TableCell>
            <TableCell class="text-right">
              <Button
                variant="ghost"
                size="icon-sm"
                :disabled="pendingKey === rowId(row)"
                :aria-label="$t('settings.audio_analysis_failures.delete')"
                :title="$t('settings.audio_analysis_failures.delete')"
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
import { formatRelativeTime } from "@/helpers/utils";
import { $t } from "@/plugins/i18n";
import { api } from "@/plugins/api";
import SettingsFoldRow from "@/components/settings/SettingsFoldRow.vue";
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
import { Trash2, TriangleAlert } from "@lucide/vue";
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

const pendingKey = ref<string | null>(null);
const clearingAll = ref(false);

// nothing until the failures are known
const state = computed(() => {
  if (!loaded.value) return undefined;
  return total.value > 0
    ? String(total.value)
    : $t("settings.audio_analysis_failures.state_none");
});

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
