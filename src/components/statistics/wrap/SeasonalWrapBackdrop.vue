<template>
  <div class="absolute inset-0 overflow-hidden bg-black" aria-hidden="true">
    <!-- scaled up so the blur bleeds from the artwork instead of the black edge -->
    <img
      v-if="image"
      :src="image"
      alt=""
      draggable="false"
      class="size-full scale-[1.3] object-cover"
      :class="look.image"
    />
    <div class="absolute inset-0" :class="look.scrim"></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    // the artwork to blur, none leaves the scene black
    image?: string;
    // "strong" is darker and calmer, for scenes with charts
    variant?: "default" | "strong";
  }>(),
  { image: undefined, variant: "default" },
);

const LOOKS = {
  // 0.64 keeps small white text at 4.5:1 on light artwork; darker at the foot, where the dots sit
  default: {
    image: "blur-[36px] saturate-[1.6]",
    scrim:
      "bg-[linear-gradient(180deg,rgb(0_0_0/0.64)_0%,rgb(0_0_0/0.64)_62%,rgb(0_0_0/0.88)_100%)]",
  },
  strong: {
    image: "blur-[64px] saturate-[1.2] brightness-[0.7]",
    scrim:
      "bg-[linear-gradient(180deg,rgb(0_0_0/0.55)_0%,rgb(0_0_0/0.5)_40%,rgb(0_0_0/0.82)_100%)]",
  },
};

const look = computed(() => LOOKS[props.variant]);
</script>
