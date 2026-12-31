<template>
  <!-- compact clips the logo to the symbol it starts with -->
  <span
    class="inline-block h-[10px] shrink-0 overflow-hidden"
    :class="{ 'w-3': compact }"
  >
    <img
      :src="dolbyAtmosLogo"
      width="71"
      height="10"
      alt="Dolby Atmos"
      title="Dolby Atmos"
      class="block max-w-none opacity-60 dark:invert"
    />
  </span>
</template>

<script setup lang="ts">
import dolbyAtmosLogo from "@/assets/dolby-atmos-logo.svg";

defineProps<{
  compact?: boolean;
}>();
</script>
