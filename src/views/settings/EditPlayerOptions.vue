<template>
  <section class="p-6 max-md:px-3 max-md:py-4">
    <SettingsHeaderCard
      :icon="SlidersHorizontal"
      :title="$t('settings.category.options')"
      :description="playerName"
      hide-menu
    />

    <Card v-if="playerOptions.length > 0" class="gap-0 py-0">
      <CardContent class="px-6 pb-5">
        <section
          v-if="playerOptionsSettable.length > 0"
          class="pt-7 first:pt-5"
        >
          <h4 :class="SECTION_HEADING_CLASS">
            <span>{{ $t("player_options.settable_section") }}</span>
            <span class="h-px flex-1 bg-border"></span>
          </h4>
          <PlayerOptionField
            v-for="option in playerOptionsSettable"
            :key="option.key"
            :player-option="option"
            :player-id="props.playerId"
          />
        </section>

        <section
          v-if="playerOptionsReadOnly.length > 0"
          class="pt-7 first:pt-5"
        >
          <h4 :class="SECTION_HEADING_CLASS">
            <span>{{ $t("player_options.read_only_section") }}</span>
            <span class="h-px flex-1 bg-border"></span>
          </h4>
          <div
            v-for="option in playerOptionsReadOnly"
            :key="option.key"
            class="flex min-h-10 items-center justify-between gap-3 py-2 text-sm"
          >
            <span class="min-w-0">{{ option.name }}</span>
            <span class="text-muted-foreground min-w-0 text-right break-words">
              {{ formatPlayerOptionValue(option) }}
            </span>
          </div>
        </section>
      </CardContent>
    </Card>
  </section>
</template>

<script setup lang="ts">
import { Card, CardContent } from "@/components/ui/card";
import { formatPlayerOptionValue } from "@/helpers/player_option";
import api from "@/plugins/api";
import {
  EventType,
  PlayerOption,
  PlayerOptionType,
} from "@/plugins/api/interfaces";
import { onBeforeUnmount, computed, ref, watch } from "vue";
import { SlidersHorizontal } from "@lucide/vue";
import PlayerOptionField from "./PlayerOptionField.vue";
import SettingsHeaderCard from "./SettingsHeaderCard.vue";

const SECTION_HEADING_CLASS =
  "mb-5 flex items-center gap-3 text-xs font-medium tracking-wider text-primary uppercase";

// props
const props = defineProps<{
  playerId: string;
}>();

// global refs
const playerName = ref<string>();
const playerOptions = ref<PlayerOption[]>([]);
const playerOptionsSettable = computed(() => {
  return playerOptions.value.filter((x) => !x.read_only);
});
const playerOptionsReadOnly = computed(() => {
  return playerOptions.value.filter((x) => x.read_only);
});

// Full load on entry
watch(
  () => props.playerId,
  async (val) => {
    if (val) {
      const player = await api.getPlayer(val);
      playerName.value = player.name;

      // sort for more consistency in UI experience
      const arrBool: PlayerOption[] = [];
      const arrNumber: PlayerOption[] = [];
      const arrString: PlayerOption[] = [];
      const arrSelect: PlayerOption[] = [];
      const arrSensor: PlayerOption[] = [];

      player.options.forEach((option) => {
        if (option.read_only) {
          arrSensor.push(option);
        } else if (option.options && option.options.length > 0) {
          arrSelect.push(option);
        } else if (option.type === PlayerOptionType.STRING) {
          arrString.push(option);
        } else if (option.type === PlayerOptionType.BOOLEAN) {
          arrBool.push(option);
        } else {
          arrNumber.push(option);
        }
      });

      playerOptions.value = [
        arrBool.sort((a, b) => a.key.localeCompare(b.key)),
        arrNumber.sort((a, b) => a.key.localeCompare(b.key)),
        arrString.sort((a, b) => a.key.localeCompare(b.key)),
        arrSelect.sort((a, b) => a.key.localeCompare(b.key)),
        arrSensor.sort((a, b) => a.key.localeCompare(b.key)),
      ].flat();
    }
  },
  { immediate: true },
);

// subscribe to option updates
const unsub = api.subscribe(
  EventType.PLAYER_OPTIONS_UPDATED,
  // data: [old , new ]
  (evt: { data: [PlayerOption[], PlayerOption[]] }) => {
    evt.data[1].forEach((updatedOption) => {
      const optionIndex = playerOptions.value.findIndex(
        (prevOption) => prevOption.key === updatedOption.key,
      );
      if (optionIndex === -1) {
        // option not yet present
        playerOptions.value.push(updatedOption);
        return;
      }
      playerOptions.value[optionIndex] = updatedOption;
    });
  },
  props.playerId,
);
onBeforeUnmount(unsub);
</script>
