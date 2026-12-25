<template>
  <div class="flex flex-col gap-6 p-6 max-md:gap-5 max-md:px-3 max-md:py-4">
    <SettingsPageHeader page="genres" />

    <Alert v-if="genreTagsAsIs" variant="info" data-testid="genre-tags-as-is">
      <Info aria-hidden="true" />
      <AlertDescription>
        {{ $t("settings.genre_tags_as_is_notice") }}
        <RouterLink
          :to="settingsPageRoute('library')"
          class="font-medium underline underline-offset-4"
        >
          {{ $t("settings.library.title") }}
        </RouterLink>
      </AlertDescription>
    </Alert>

    <!-- Genre Library Administration -->
    <Card>
      <CardHeader>
        <div class="flex items-center gap-2">
          <ChartGantt class="size-4 text-primary" />
          <CardTitle>{{ $t("settings.genre_statistics") }}</CardTitle>
        </div>
        <CardDescription>{{
          $t("settings.genre_statistics_description")
        }}</CardDescription>
      </CardHeader>
      <CardContent class="p-0">
        <GenreTable :version="tableVersion" />
      </CardContent>
    </Card>

    <!-- Music tags -->
    <Card>
      <CardHeader>
        <div class="flex items-center gap-2">
          <Tags class="size-4 text-primary" />
          <CardTitle>{{ $t("genre_manage.tags_title") }}</CardTitle>
        </div>
        <CardDescription>{{
          $t("genre_manage.tags_description")
        }}</CardDescription>
      </CardHeader>
      <CardContent class="p-0">
        <GenreTagTable :key="tableVersion" />
      </CardContent>
    </Card>

    <!-- Restore Options -->
    <Card>
      <CardHeader>
        <div class="flex items-center gap-2">
          <RefreshCw class="size-4 text-primary" />
          <CardTitle>{{ $t("settings.restore_genres") }}</CardTitle>
        </div>
      </CardHeader>
      <CardContent class="space-y-4">
        <div v-if="genreTagsAsIs === false" class="space-y-2">
          <p class="text-sm font-semibold">
            {{ $t("settings.restore_missing_defaults") }}
          </p>
          <p class="text-sm text-muted-foreground">
            {{ $t("settings.restore_missing_defaults_description") }}
          </p>
          <GenreRestorePanel
            :button-text="$t('settings.restore_missing_defaults')"
            :loading="restoreInProgress || fullRestoreInProgress"
            @restore="showRestoreDialog = true"
          />
        </div>

        <Separator v-if="genreTagsAsIs === false" />

        <div class="space-y-2">
          <p class="text-sm font-semibold">
            {{ $t("settings.full_restore_genres") }}
          </p>
          <p class="text-sm text-muted-foreground">
            {{
              $t(
                genreTagsAsIs
                  ? "settings.full_restore_genres_as_is_description"
                  : "settings.full_restore_genres_description",
              )
            }}
          </p>
          <GenreRestorePanel
            :button-text="$t('settings.full_restore_genres')"
            :loading="restoreInProgress || fullRestoreInProgress"
            destructive
            @restore="showFullRestoreDialog = true"
          />
        </div>
      </CardContent>
    </Card>

    <GenreRestoreDialogs
      v-model:show-restore-dialog="showRestoreDialog"
      v-model:show-full-restore-dialog="showFullRestoreDialog"
      v-model:show-full-restore-dialog2="showFullRestoreDialog2"
      v-model:restore-content-type="restoreContentType"
      :content-type-options="restoreContentTypeOptions"
      :tags-as-is="genreTagsAsIs === true"
      :restore-in-progress="restoreInProgress"
      :full-restore-in-progress="fullRestoreInProgress"
      @restore="restoreDefaults"
      @full-restore-step2="showFullRestoreStep2"
      @full-restore="fullRestore"
    />
  </div>
</template>

<script setup lang="ts">
import { ChartGantt, Info, RefreshCw, Tags } from "@lucide/vue";
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";
import { toast } from "vue-sonner";

import GenreRestoreDialogs from "@/components/genre/GenreRestoreDialogs.vue";
import GenreRestorePanel from "@/components/genre/GenreRestorePanel.vue";
import GenreTable from "@/components/genre/GenreTable.vue";
import GenreTagTable from "@/components/genre/GenreTagTable.vue";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useGenreTagsAsIs } from "@/composables/useGenreTagsAsIs";
import { settingsPageRoute } from "@/helpers/settings_sections";
import { api } from "@/plugins/api";

const { t } = useI18n();

const genreTagsAsIs = useGenreTagsAsIs();

const tableVersion = ref(0);
const restoreInProgress = ref(false);
const fullRestoreInProgress = ref(false);
const showRestoreDialog = ref(false);
const showFullRestoreDialog = ref(false);
const showFullRestoreDialog2 = ref(false);

// Targeted, non-destructive restore: restore only the chosen taxonomy's defaults.
const restoreContentType = ref<"all" | "music" | "podcast" | "audiobook">(
  "all",
);
const restoreContentTypeOptions = [
  { value: "all", label: t("genre_content_type.all") },
  { value: "music", label: t("genre_content_type.music") },
  { value: "podcast", label: t("genre_content_type.podcasts") },
  { value: "audiobook", label: t("genre_content_type.audiobooks") },
];

const restoreDefaults = async () => {
  restoreInProgress.value = true;
  try {
    const restored = await api.restoreGenreDefaults(
      false,
      restoreContentType.value,
    );
    showRestoreDialog.value = false;
    if (restored.length === 0) {
      toast.info(t("settings.restore_all_present"));
    } else {
      toast.success(t("settings.restore_success", [restored.length]));
    }
    tableVersion.value++;
  } catch (error) {
    toast.error(t("settings.restore_defaults_failed"));
  } finally {
    restoreInProgress.value = false;
  }
};

const showFullRestoreStep2 = () => {
  showFullRestoreDialog.value = false;
  showFullRestoreDialog2.value = true;
};

const fullRestore = async () => {
  fullRestoreInProgress.value = true;
  try {
    const restored = await api.restoreGenreDefaults(true);
    showFullRestoreDialog2.value = false;
    toast.success(
      genreTagsAsIs.value
        ? t("settings.full_restore_as_is_success")
        : t("settings.full_restore_success", [restored.length]),
    );
    tableVersion.value++;
  } catch (error) {
    toast.error(t("settings.full_restore_failed"));
  } finally {
    fullRestoreInProgress.value = false;
  }
};
</script>
