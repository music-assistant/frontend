<template>
  <div class="absolute inset-0 overflow-hidden bg-black" aria-hidden="true">
    <!-- scaled up so the blur bleeds from the artwork instead of the black edge -->
    <img
      v-if="image"
      :src="image"
      alt=""
      draggable="false"
      class="size-full scale-[1.3] object-cover blur-[36px] saturate-[1.6]"
    />
    <!-- 0.64 keeps small white text at 4.5:1 on light artwork; darker at the foot, where the dots sit -->
    <div
      class="absolute inset-0 bg-[linear-gradient(180deg,rgb(0_0_0/0.64)_0%,rgb(0_0_0/0.64)_62%,rgb(0_0_0/0.88)_100%)]"
    ></div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  // the artwork to blur, none leaves the scene black
  image?: string;
}>();
</script>
