<template>
  <div class="audio-processing-stage" :data-stage="stage.key">
    <span class="audio-processing-stage-connector" aria-hidden="true"></span>
    <span class="audio-processing-stage-icon" aria-hidden="true">
      <ProviderIcon
        v-if="stage.providerIconDomain"
        :domain="stage.providerIconDomain"
        :size="18"
        :monochrome="true"
        class="audio-processing-stage-provider-icon"
      />
      <component :is="stage.icon" v-else :size="18" />
    </span>
    <div class="audio-processing-stage-copy">
      <div class="audio-processing-stage-primary">
        <button
          v-if="stage.link"
          type="button"
          class="audio-processing-stage-title audio-processing-stage-link"
          :title="stage.link.label"
          :aria-label="`${stage.title}, ${stage.link.label}`"
          @click="openLink(stage.link)"
        >
          {{ stage.title }}
        </button>
        <span v-else class="audio-processing-stage-title">{{
          stage.title
        }}</span>
        <!-- lowered by the tail of its "y", so its letters share the title's baseline;
             next to a badge the row only has room for the symbol -->
        <DolbyAtmosLogo
          v-if="stage.dolbyAtmos"
          :compact="!!stage.badge"
          class="translate-y-[23%]"
        />
        <span v-if="stage.badge" class="audio-processing-stage-badge">
          {{ stage.badge }}
        </span>
      </div>
      <div
        v-if="stage.subtitleParts?.length"
        class="audio-processing-stage-subtitle"
      >
        <button
          v-if="stage.subtitleLink"
          type="button"
          class="audio-processing-stage-link"
          :title="stage.subtitleLink.label"
          @click="openLink(stage.subtitleLink)"
        >
          {{ stage.subtitleParts.join(" · ") }}
        </button>
        <template v-else>
          <span
            v-for="(part, index) in stage.subtitleParts"
            :key="`${index}-${part}`"
            class="audio-processing-stage-subtitle-part"
            :class="{
              'audio-processing-stage-subtitle-part--atomic':
                stage.atomicSubtitleParts,
            }"
          >
            {{ index === 0 ? part : ` · ${part}` }}
          </span>
        </template>
      </div>
    </div>
    <Popover v-if="stage.details?.length">
      <PopoverTrigger as-child>
        <button
          type="button"
          class="audio-processing-stage-info"
          :aria-label="
            $t('streamdetails.more_info_for', {
              item: stage.title,
            })
          "
          :aria-describedby="detailsId"
        >
          <Info :size="14" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        :aria-label="
          $t('streamdetails.more_info_for', {
            item: stage.title,
          })
        "
        class="audio-processing-stage-details-popover z-[10001] w-fit max-w-[280px] p-2 text-left text-xs"
        @open-auto-focus="focusDetails"
      >
        <div
          ref="detailsFocusTarget"
          class="audio-processing-stage-detail-content outline-none"
          tabindex="-1"
          role="document"
        >
          <ul class="m-0 grid list-none gap-1 p-0 leading-snug">
            <li
              v-for="(detail, index) in stage.details"
              :key="`${index}-${detail}`"
            >
              {{ detail }}
            </li>
          </ul>
        </div>
      </PopoverContent>
    </Popover>
    <span v-if="stage.details?.length" :id="detailsId" class="sr-only">
      {{ stage.details.join(". ") }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { ref, useId } from "vue";
import { Info } from "@lucide/vue";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import DolbyAtmosLogo from "@/components/DolbyAtmosLogo.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import type {
  AudioProcessingDisplayStage,
  AudioProcessingStageLink,
} from "@/composables/useAudioProcessingDetails";
import { $t } from "@/plugins/i18n";
import router from "@/plugins/router";
import { store } from "@/plugins/store";

defineProps<{ stage: AudioProcessingDisplayStage }>();
const emit = defineEmits<{
  // the stage opened the page it links to
  (e: "navigate"): void;
}>();
const detailsId = useId();
const detailsFocusTarget = ref<HTMLElement>();

// the page would otherwise open behind the fullscreen player or players menu
async function openLink(link: AudioProcessingStageLink): Promise<void> {
  store.showFullscreenPlayer = false;
  store.showPlayersMenu = false;
  emit("navigate");
  router.push(link.resolve ? await link.resolve() : link.to);
}

function focusDetails(event: Event): void {
  event.preventDefault();
  detailsFocusTarget.value?.focus();
}
</script>

<style>
.audio-processing-stage-details-popover[data-slot="popover-content"] {
  max-height: min(
    320px,
    var(--reka-popover-content-available-height, calc(100dvh - 16px))
  );
  overflow-y: auto;
  overscroll-behavior: contain;
}
</style>
