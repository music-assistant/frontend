<template>
  <div class="ed-discover">
    <Toolbar
      :is-discover-page="true"
      :icon="Compass"
      class="bg-background"
      :title="$t('discover')"
    >
      <template #append>
        <Button
          v-if="!editMode"
          ref="editPencilButton"
          variant="ghost"
          size="icon"
          class="opacity-80"
          :title="$t('homescreen_edit_enable')"
          :aria-label="$t('homescreen_edit_enable')"
          @click="handleHomescreenEditToggle"
        >
          <SquarePen class="size-5" />
        </Button>
      </template>
    </Toolbar>

    <!-- Provider error warning banner: message on the left, actions pinned
         right so the bar never reads as empty on wide screens. A phone puts
         the action under the message so the text keeps the width. -->
    <Alert
      v-if="hasProviderErrors && showProviderWarning"
      variant="destructive"
      class="provider-alert mb-6 mt-4 flex w-auto items-center max-md:mx-4 max-md:grid max-md:has-[>svg]:grid-cols-[auto_1fr_auto] max-md:gap-y-3 md:mx-7 gap-3 bg-destructive/8 py-3 pl-4 pr-3 [&>svg]:translate-y-0"
    >
      <CircleAlert class="size-5 shrink-0" />
      <AlertDescription class="min-w-0 flex-1 text-destructive">
        {{ $t("settings.provider_requires_attention_detail") }}
      </AlertDescription>
      <Button
        variant="destructive"
        size="sm"
        class="shrink-0 max-md:col-start-2 max-md:row-start-2 max-md:justify-self-start"
        @click="navigateToProviders"
      >
        {{ $t("settings.fix_now") }}
        <ArrowRight class="size-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        class="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive max-md:col-start-3 max-md:row-start-1"
        :aria-label="$t('close')"
        @click="showProviderWarning = false"
      >
        <X class="size-4" />
      </Button>
    </Alert>

    <!-- Newly discovered devices that still need setup; Review opens the
         players list filtered down to them. -->
    <Alert
      v-if="
        canConfigurePlayers &&
        showSetupPrompt &&
        !onboardingActive &&
        playersNeedingSetup.length > 0
      "
      variant="warning"
      class="mb-6 mt-4 flex w-auto items-center max-md:mx-4 max-md:grid max-md:has-[>svg]:grid-cols-[auto_1fr_auto] max-md:gap-y-3 md:mx-7 gap-3 py-3 pl-4 pr-3 [&>svg]:translate-y-0"
    >
      <TriangleAlert class="size-5 shrink-0" />
      <AlertDescription class="min-w-0 flex-1">
        {{
          $t("players_need_setup", playersNeedingSetup.length, {
            named: { count: playersNeedingSetup.length },
          })
        }}
      </AlertDescription>
      <Button
        variant="warning"
        size="sm"
        class="shrink-0 max-md:col-start-2 max-md:row-start-2 max-md:justify-self-start"
        @click="reviewSetupPlayers"
      >
        {{ $t("review_setup") }}
        <ArrowRight class="size-3.5" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        class="shrink-0 max-md:col-start-3 max-md:row-start-1"
        :aria-label="$t('close')"
        @click="showSetupPrompt = false"
      >
        <X class="size-4" />
      </Button>
    </Alert>

    <HomeWidgetRows :edit-mode="editMode" />

    <!-- Floating exit button while editing the home screen; it stands in for
         the toolbar pencil it would otherwise cover -->
    <Button
      v-if="editMode"
      ref="editDoneButton"
      class="ed-edit-done"
      @click="handleHomescreenEditToggle"
    >
      <Check class="size-4" />
      {{ $t("homescreen_edit_disable") }}
    </Button>
  </div>
</template>

<script setup lang="ts">
import HomeWidgetRows from "@/components/HomeWidgetRows.vue";
import Toolbar from "@/components/Toolbar.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useOnboarding } from "@/composables/useOnboarding";
import { providerListingRoute } from "@/helpers/settings_sections";
import { api } from "@/plugins/api";
import { Scope } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import {
  ArrowRight,
  Check,
  CircleAlert,
  Compass,
  SquarePen,
  TriangleAlert,
  X,
} from "@lucide/vue";
import { computed, nextTick, onMounted, ref, useTemplateRef } from "vue";
import { type RouteLocationRaw, useRouter } from "vue-router";

const router = useRouter();
const editMode = ref(false);
const hasProviderErrors = ref(false);
const showProviderWarning = ref(true);
// where the first provider with an error is listed
const erroredProviderRoute = ref<RouteLocationRaw | null>(null);
const canConfigurePlayers = computed(() =>
  authManager.hasScope(Scope.CONFIG_PLAYERS_WRITE),
);
const showSetupPrompt = ref(true);
const { active: onboardingActive } = useOnboarding();

const playersNeedingSetup = computed(() =>
  Object.values(api.players).filter(
    (player) => player.enabled && player.needs_setup,
  ),
);

const reviewSetupPlayers = () => {
  router.push({ name: "playersettings", query: { status: "needs_setup" } });
};

const editPencilButton =
  useTemplateRef<InstanceType<typeof Button>>("editPencilButton");
const editDoneButton =
  useTemplateRef<InstanceType<typeof Button>>("editDoneButton");

// the button that was used disappears, so focus moves to the one replacing it
const handleHomescreenEditToggle = async () => {
  editMode.value = !editMode.value;
  await nextTick();
  const next = editMode.value ? editDoneButton.value : editPencilButton.value;
  (next?.$el as HTMLElement | undefined)?.focus({ preventScroll: true });
};

const navigateToProviders = () => {
  router.push(erroredProviderRoute.value ?? { name: "settings" });
};

onMounted(async () => {
  // the warning leads on to every provider type, not just a member's own music sources
  if (authManager.hasScope(Scope.CONFIG_PROVIDERS_WRITE)) {
    try {
      const configs = await api.getProviderConfigs();
      const firstError = configs.find(
        (config) => config.enabled && config.last_error,
      );
      hasProviderErrors.value = !!firstError;
      erroredProviderRoute.value = firstError
        ? providerListingRoute(
            firstError,
            api.providerManifests[firstError.domain]?.provides,
          )
        : null;
    } catch {
      // Ignore errors - this is a best-effort feature
    }
  }
});
</script>

<style scoped>
.provider-alert {
  border-color: var(--destructive) !important;
}

.ed-discover {
  background:
    radial-gradient(
      1200px 600px at 20% -10%,
      color-mix(in srgb, var(--primary) 10%, transparent),
      transparent 60%
    ),
    var(--background);
  min-height: 100%;
}

.ed-edit-done {
  position: fixed;
  right: calc(24px + var(--device-inset-right));
  top: calc(24px + var(--device-inset-top));
  /* Only has to clear the drag ghost in HomeWidgetRows, so it stays out of the
     global stacking scale and below the player bar and its backdrops. */
  z-index: 60;
  /* Outweighs the equally-!important radius the button's own variants carry. */
  border-radius: 999px !important;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
}
</style>
