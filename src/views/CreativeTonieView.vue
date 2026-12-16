<template>
  <section
    class="flex h-full min-h-0 w-full flex-col gap-3 p-4 max-md:h-auto md:p-6"
  >
    <header class="flex items-center gap-3">
      <div class="min-w-0 flex-1">
        <h1
          class="inline-flex items-center text-2xl font-semibold tracking-tight"
        >
          <ToyBrick class="mr-2 h-5 w-5" />
          {{ $t("providers.creative_tonie.title") }}
        </h1>
        <p class="text-sm text-muted-foreground">
          {{ $t("providers.creative_tonie.subtitle") }}
        </p>
      </div>
      <Button
        variant="ghost-icon"
        size="icon-sm"
        :disabled="loading"
        :aria-label="$t('providers.creative_tonie.refresh')"
        @click="refresh"
      >
        <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
      </Button>
    </header>

    <TonieStrip
      :label="$t('providers.creative_tonie.title')"
      :active-selector="activeKey ? `[data-tonie='${activeKey}']` : undefined"
    >
      <TonieCard
        v-for="tonie in tonies"
        :key="tonie.key"
        :data-tonie="tonie.key"
        :tonie="tonie"
        :selected="tonie.key === activeKey"
        @select="selectTonie"
      />
    </TonieStrip>

    <div class="flex min-h-0 flex-1 gap-3 max-md:flex-none max-md:flex-col">
      <TonieLibraryPanel
        class="max-md:h-[65vh] max-md:flex-none"
        :can-add="canAdd"
        @add="(uris) => addToDraft(uris, { tonieKey: activeKey ?? undefined })"
      />
      <TonieDraftPanel
        class="max-md:h-[65vh] max-md:flex-none"
        :tonie="activeTonie"
        :draft="draft"
        :submitting="!!activeKey && submitting === activeKey"
        @update="updateDraft"
        @tempo="setTempo"
        @discard="discardDraft"
        @save="saveDraft"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import TonieCard from "@/components/creative-tonie/TonieCard.vue";
import TonieDraftPanel from "@/components/creative-tonie/TonieDraftPanel.vue";
import TonieLibraryPanel from "@/components/creative-tonie/TonieLibraryPanel.vue";
import TonieStrip from "@/components/creative-tonie/TonieStrip.vue";
import { Button } from "@/components/ui/button";
import { useCreativeTonies } from "@/composables/creative-tonie/useCreativeTonies";
import { isSaving } from "@/helpers/creative_tonie";
import { $t } from "@/plugins/i18n";
import { RefreshCw, ToyBrick } from "@lucide/vue";
import { computed, onMounted, onUnmounted } from "vue";
import { toast } from "vue-sonner";

const {
  tonies,
  activeKey,
  activeTonie,
  draft,
  loading,
  submitting,
  loadTonies,
  selectTonie,
  updateDraft,
  setTempo,
  addToDraft,
  discardDraft,
  saveDraft,
  watchServer,
} = useCreativeTonies();

const canAdd = computed(
  () => !!activeTonie.value && !isSaving(activeTonie.value),
);

async function refresh(): Promise<void> {
  await loadTonies(true);
  toast.success($t("providers.creative_tonie.toast.refreshed"));
}

let stopWatching: (() => void) | undefined;
onMounted(() => {
  stopWatching = watchServer();
  void loadTonies();
});
onUnmounted(() => stopWatching?.());
</script>
