<template>
  <section
    :class="
      cn(
        'pb-16 text-foreground md:px-7 md:pt-7 max-md:px-4 max-md:pt-4',
        store.mobileLayout && 'pb-0',
      )
    "
  >
    <div class="mx-auto flex max-w-[1320px] flex-col gap-4">
      <header class="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          :aria-label="$t('back')"
          @click="navigateBack"
        >
          <ArrowLeft class="size-[22px]" aria-hidden="true" />
        </Button>
        <div class="flex flex-col gap-0.5">
          <h1 class="m-0 text-[28px] font-bold">
            {{ $t("statistics_hidden_tracks") }}
          </h1>
          <p class="m-0 text-sm text-muted-foreground">
            {{ $t("statistics_hidden_tracks_subtitle") }}
          </p>
        </div>
      </header>

      <section
        class="flex min-w-0 flex-col gap-3.5 rounded-2xl border bg-card p-[22px] text-card-foreground"
        :aria-busy="loading"
      >
        <div v-if="loading" class="flex flex-col gap-2">
          <Skeleton v-for="i in 4" :key="i" class="h-14 rounded-lg" />
        </div>

        <p v-else-if="error" class="m-0 text-sm text-destructive" role="alert">
          {{ $t("statistics_section_failed") }}
        </p>

        <p
          v-else-if="tracks.length === 0"
          class="m-0 text-sm text-muted-foreground"
        >
          {{ $t("statistics_hidden_tracks_empty") }}
        </p>

        <ul v-else class="m-0 flex list-none flex-col gap-1 p-0">
          <li
            v-for="track in tracks"
            :key="track.item.item_id + track.item.provider"
            class="flex items-center gap-3 rounded-lg px-2 py-2"
          >
            <span class="size-10 shrink-0 overflow-hidden rounded-md">
              <MediaItemThumb :item="track.item" :size="THUMB_SIZE" alt="" />
            </span>
            <span class="min-w-0 flex-1 truncate">
              <span class="block font-medium">{{ track.item.name }}</span>
              <span
                v-if="track.hidden_at"
                class="block text-xs text-muted-foreground"
              >
                {{ formatDate(track.hidden_at, locale) }}
              </span>
            </span>
            <Button
              variant="ghost"
              size="icon"
              :aria-label="$t('statistics_show_track')"
              :title="$t('statistics_show_track')"
              @click="unhide(track)"
            >
              <Eye class="size-4" />
            </Button>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import MediaItemThumb from "@/components/MediaItemThumb.vue";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCanonicalLocale } from "@/composables/useCanonicalLocale";
import { useEscapeBack } from "@/composables/useEscapeBack";
import { formatDate } from "@/helpers/statistics_format";
import { goBack } from "@/helpers/navigation";
import { cn } from "@/lib/utils";
import api from "@/plugins/api";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import type { HiddenTrack } from "@/plugins/api/interfaces";
import { store } from "@/plugins/store";
import { ArrowLeft, Eye } from "@lucide/vue";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { toast } from "vue-sonner";

const THUMB_SIZE = 40;

const locale = useCanonicalLocale();
const router = useRouter();

function navigateBack() {
  goBack(router, { name: "statistics" });
}

useEscapeBack(navigateBack);

const tracks = ref<HiddenTrack[]>([]);
const loading = ref(false);
const error = ref(false);

async function load() {
  loading.value = tracks.value.length === 0;
  error.value = false;
  try {
    tracks.value = await api.listHiddenTracks();
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}

async function unhide(track: HiddenTrack) {
  try {
    await api.showTrack(track.item.item_id, track.item.provider, {
      suppressGlobalError: true,
    });
    eventbus.emit("statisticsHiddenTracksChanged");
    toast.success($t("statistics_hidden_track_removed"));
  } catch {
    toast.error($t("statistics_hidden_track_undo_failed"));
  }
}

onMounted(() => {
  void load();
  eventbus.on("statisticsHiddenTracksChanged", load);
});
onBeforeUnmount(() => {
  eventbus.off("statisticsHiddenTracksChanged", load);
});
</script>
