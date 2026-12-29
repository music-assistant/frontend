<template>
  <div class="media-image relative size-full">
    <img
      v-if="placeholderSrc"
      loading="lazy"
      :src="placeholderSrc"
      alt=""
      aria-hidden="true"
      class="media-image__placeholder absolute inset-0 size-full motion-safe:transition-opacity motion-safe:duration-300"
      :class="[fitClass, placeholderClass, { 'opacity-0': imageLoaded }]"
    />
    <img
      v-if="src"
      ref="image"
      :loading="loading"
      :src="src"
      :alt="alt"
      class="media-image__image absolute inset-0 size-full motion-safe:transition-opacity motion-safe:duration-300"
      :class="[
        fitClass,
        imageClass,
        { 'opacity-0': placeholderSrc && !imageLoaded },
      ]"
      @load="onLoad"
      @error="onError"
    />
    <slot v-if="!imageLoaded && !imageFailed" name="placeholder" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from "vue";

interface Props {
  src?: string;
  alt?: string;
  placeholderSrc?: string;
  fit?: "contain" | "cover";
  loading?: "eager" | "lazy";
  imageClass?: string;
  placeholderClass?: string;
}

const props = withDefaults(defineProps<Props>(), {
  src: undefined,
  alt: "",
  placeholderSrc: undefined,
  fit: "cover",
  loading: "lazy",
  imageClass: undefined,
  placeholderClass: undefined,
});

const emit = defineEmits<{
  load: [event: Event];
  error: [event: Event];
}>();

const fitClass = computed(() =>
  props.fit === "contain" ? "object-contain" : "object-cover",
);
const image = useTemplateRef("image");
const imageLoaded = ref(false);
const imageFailed = ref(false);

watch(
  () => props.src,
  () => {
    imageFailed.value = false;
    // a cached image swaps at once, without fading
    if (!image.value?.complete) imageLoaded.value = false;
  },
  { flush: "post" },
);

function onLoad(event: Event) {
  imageLoaded.value = true;
  imageFailed.value = false;
  emit("load", event);
}

function onError(event: Event) {
  imageLoaded.value = false;
  imageFailed.value = true;
  emit("error", event);
}
</script>
