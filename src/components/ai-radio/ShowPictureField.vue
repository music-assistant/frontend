<template>
  <div class="flex flex-col gap-1.5">
    <Label>{{ $t("providers.ai_radio.customize.picture_label") }}</Label>
    <div class="flex items-center gap-4">
      <div class="size-24 shrink-0 overflow-hidden rounded-[6px]">
        <ShowArtwork :image="image" :playlist="playlist" :alt="showName" />
      </div>
      <div class="flex min-w-0 flex-col gap-2">
        <p class="text-xs text-muted-foreground">
          {{ $t("providers.ai_radio.customize.picture_help") }}
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <Button variant="outline" :disabled="busy" @click="pickFile">
            <Spinner v-if="busy" />
            <ImagePlus v-else />
            {{ $t("choose_image") }}
          </Button>
          <Button
            v-if="image"
            variant="destructive"
            :disabled="busy"
            @click="removeImage"
          >
            <ImageOff />
            {{ $t("remove_custom_image") }}
          </Button>
        </div>
      </div>
    </div>
    <Alert v-if="uploadError" variant="destructive">
      <AlertDescription>{{ uploadError }}</AlertDescription>
    </Alert>
    <input
      ref="fileInputRef"
      type="file"
      :accept="CUSTOM_IMAGE_ACCEPT"
      class="hidden"
      :aria-label="$t('choose_image')"
      @change="onFileSelected"
    />
  </div>
</template>

<script setup lang="ts">
import ShowArtwork from "@/components/ai-radio/ShowArtwork.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useShows } from "@/composables/ai-radio/useShows";
import {
  CUSTOM_IMAGE_ACCEPT,
  MAX_CUSTOM_IMAGE_BYTES,
  readFileAsBase64,
} from "@/helpers/customImage";
import { ApiCommandError } from "@/plugins/api";
import type { MediaItemImage, Playlist } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { ImageOff, ImagePlus } from "@lucide/vue";
import { ref } from "vue";
import { toast } from "vue-sonner";

const props = defineProps<{
  stationId: string;
  showName: string;
  playlist?: Playlist;
}>();

// the picture is stored as soon as it is chosen, apart from the show's Save
const image = defineModel<MediaItemImage | undefined>("image");

const { setShowImage, removeShowImage } = useShows();

const fileInputRef = ref<HTMLInputElement | null>(null);
const uploadError = ref("");
const busy = ref(false);

function pickFile() {
  fileInputRef.value?.click();
}

async function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Allow re-picking the same file after a failed upload.
  input.value = "";
  uploadError.value = "";
  if (!file || busy.value) return;
  if (file.size > MAX_CUSTOM_IMAGE_BYTES) {
    uploadError.value = $t("image_too_large", [
      Math.round(MAX_CUSTOM_IMAGE_BYTES / 1024 / 1024),
    ]);
    return;
  }
  busy.value = true;
  try {
    const data = await readFileAsBase64(file);
    const updated = await setShowImage(props.stationId, data);
    image.value = updated.image;
    toast.success($t("custom_image_updated"));
  } catch (error) {
    // The server explains why (size, unsupported format), and that message
    // is more useful than anything we could write here.
    uploadError.value =
      error instanceof ApiCommandError && error.details
        ? error.details
        : $t("custom_image_upload_failed");
  } finally {
    busy.value = false;
  }
}

async function removeImage() {
  if (busy.value) return;
  busy.value = true;
  uploadError.value = "";
  try {
    const updated = await removeShowImage(props.stationId);
    image.value = updated.image;
    toast.success($t("custom_image_removed"));
  } catch {
    toast.error($t("custom_image_remove_failed"));
  } finally {
    busy.value = false;
  }
}
</script>
