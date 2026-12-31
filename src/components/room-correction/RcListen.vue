<template>
  <section class="grid gap-3">
    <div class="grid gap-4 rounded-lg border p-4">
      <div class="flex min-w-0 items-center gap-3 max-sm:flex-wrap">
        <span
          class="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground"
        >
          <img
            v-if="cover"
            :src="cover"
            alt=""
            class="size-full object-cover"
          />
          <Music v-else class="size-5" />
        </span>
        <div class="grid min-w-0 flex-1">
          <span class="truncate font-medium">
            {{
              media?.title ??
              $t("room_correction.result.listen.nothing_playing")
            }}
          </span>
          <span
            class="truncate text-sm text-muted-foreground first-letter:uppercase"
          >
            {{ where }}
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          class="max-sm:w-full"
          :disabled="resetting"
          @click="emit('chooseMusic')"
        >
          <ListMusic />
          {{ $t("room_correction.result.listen.choose_music") }}
        </Button>
      </div>

      <div v-if="player" class="grid gap-1.5">
        <span class="text-xs text-muted-foreground">
          {{ $t("room_correction.result.listen.volume") }}
        </span>
        <PlayerVolume :player="player" :enable-popout="false" />
      </div>

      <RcCorrectionSwitch
        :correction-on="correctionOn"
        :switching="switching"
        :designing="designing"
        :playing="playing"
        @set="(on) => emit('setCorrection', on)"
      />
      <RcBlindRunning v-if="blind" @show="emit('openBlind')" />

      <!-- keeps its place while nothing is heard, so starting the music moves nothing -->
      <p
        v-if="quieterDb !== null && quieterDb > 0"
        class="rounded-md bg-primary/10 px-3 py-2.5 text-sm text-muted-foreground"
        :class="{ invisible: correctionOn === null || !playing }"
      >
        {{
          $t(
            quieterDb > MUCH_QUIETER_DB
              ? "room_correction.result.listen.much_quieter"
              : "room_correction.result.listen.quieter",
          )
        }}
      </p>
    </div>

    <div class="grid gap-2">
      <Button
        size="lg"
        :disabled="designing || blind"
        :loading="saving"
        @click="emit('save')"
      >
        <Check />
        {{
          adjusting
            ? $t("room_correction.result.save")
            : correctionOn && playing && !switching
              ? $t("room_correction.result.listen.save")
              : $t("room_correction.result.listen.save_unheard")
        }}
      </Button>
      <Button size="lg" variant="outline" @click="emit('adjust')">
        <SlidersHorizontal />
        {{ $t("room_correction.adjust_sound") }}
      </Button>
      <Button
        variant="link"
        size="sm"
        class="justify-self-center font-normal text-muted-foreground hover:text-foreground"
        @click="emit('about')"
      >
        {{ $t("room_correction.about.title") }}
      </Button>
    </div>
    <Button
      v-if="!adjusting"
      variant="link"
      size="sm"
      class="justify-self-center font-normal text-muted-foreground hover:text-foreground"
      @click="emit('discard')"
    >
      {{ $t("room_correction.result.discard") }}
    </Button>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Check, ListMusic, Music, SlidersHorizontal } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import PlayerVolume from "@/layouts/default/PlayerOSD/PlayerVolume.vue";
import { getMediaImageUrl } from "@/helpers/utils";
import { api } from "@/plugins/api";
import { $t } from "@/plugins/i18n";
import RcBlindRunning from "./RcBlindRunning.vue";
import RcCorrectionSwitch from "./RcCorrectionSwitch.vue";

const MUCH_QUIETER_DB = 6;

const props = defineProps<{
  playerId: string;
  playerName: string;
  // null while nothing is compared
  correctionOn: boolean | null;
  switching: boolean;
  // a blind comparison plays, which tells no version
  blind: boolean;
  designing: boolean;
  // the version a reset picks plays only once this page has seen the new design
  resetting: boolean;
  playing: boolean;
  adjusting: boolean;
  saving: boolean;
  quieterDb: number | null;
}>();
const emit = defineEmits<{
  setCorrection: [on: boolean];
  save: [];
  adjust: [];
  about: [];
  discard: [];
  chooseMusic: [];
  openBlind: [];
}>();

const player = computed(() => api.players[props.playerId]);
const media = computed(() => player.value?.current_media);
const cover = computed(() => getMediaImageUrl(media.value?.image_url));
const where = computed(() => {
  const name = props.playing
    ? $t("room_correction.result.listen.playing_on", { name: props.playerName })
    : props.playerName;
  return media.value?.artist ? `${media.value.artist} · ${name}` : name;
});
</script>
