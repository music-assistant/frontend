<template>
  <Dialog v-model:open="model">
    <DialogContent class="sm:max-w-[520px]">
      <DialogHeader>
        <DialogTitle>{{ $t("remove_alias") }}</DialogTitle>
      </DialogHeader>
      <p>{{ $t("confirm_remove_alias", [alias || ""]) }}</p>
      <div
        v-if="preview"
        class="space-y-1 text-sm text-muted-foreground"
        role="status"
      >
        <p v-if="leavingText">
          {{
            $t("genre_manage.preview_leaving", {
              counts: leavingText,
              genre: genreName,
            })
          }}
        </p>
        <p v-if="stayingText">
          {{ $t("genre_manage.preview_staying", { counts: stayingText }) }}
        </p>
        <p>{{ resolvesToText }}</p>
      </div>
      <DialogFooter>
        <Button variant="outline" @click="model = false">
          {{ $t("cancel") }}
        </Button>
        <Button
          variant="destructive"
          :disabled="loading || previewLoading"
          @click="removeAlias"
        >
          {{ $t("remove") }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMediaCounts } from "@/helpers/genre_sources";
import { api } from "@/plugins/api";
import type { RemoveAliasPreview } from "@/plugins/api/interfaces";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

interface Props {
  alias: string | null;
  genreItemId: string;
  genreName?: string;
}

const props = defineProps<Props>();
const model = defineModel<boolean>();
const emit = defineEmits<{ removed: [] }>();

const { t } = useI18n();
const loading = ref(false);
const preview = ref<RemoveAliasPreview | null>(null);
const previewLoading = ref(false);

const leavingText = computed(() =>
  preview.value ? formatMediaCounts(preview.value.leaving) : "",
);
const stayingText = computed(() =>
  preview.value ? formatMediaCounts(preview.value.staying) : "",
);
const resolvesToText = computed(() => {
  const genres = preview.value?.resolves_to_after ?? [];
  if (genres.length)
    return t("genre_manage.preview_resolves_to", {
      tag: props.alias,
      genres: genres.map((genre) => genre.name).join(", "),
    });
  return preview.value?.becomes_own_genre
    ? t("genre_manage.preview_new_genre", { tag: props.alias })
    : t("genre_manage.preview_no_genre", { tag: props.alias });
});

// the preview is a courtesy: without it the dialog still confirms as before
watch(model, async (open) => {
  preview.value = null;
  if (!open || !props.alias) return;
  const alias = props.alias;
  previewLoading.value = true;
  try {
    const loaded = await api.previewRemoveGenreAlias(
      Number(props.genreItemId),
      alias,
    );
    if (model.value && props.alias === alias) preview.value = loaded;
  } catch {
    preview.value = null;
  } finally {
    previewLoading.value = false;
  }
});

const removeAlias = async () => {
  if (!props.alias || loading.value) return;

  loading.value = true;
  try {
    await api.removeGenreAlias(props.genreItemId, props.alias);
    model.value = false;
    emit("removed");
  } catch (error) {
    toast.error(t("remove_alias_failed"));
  } finally {
    loading.value = false;
  }
};
</script>
