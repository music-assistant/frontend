<template>
  <section class="flex h-full min-h-0 flex-col text-foreground">
    <!-- drawn by the app, so the user always sees whose page this is -->
    <header class="flex items-center gap-3 px-4 py-3 md:px-7">
      <ProviderIcon v-if="domain" :domain="domain" :size="32" hide-title />
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <h1 class="m-0 truncate text-lg font-semibold">
          {{ label }}
          <span v-if="title" class="font-normal text-muted-foreground">
            · {{ title }}
          </span>
        </h1>
        <div class="flex min-w-0 items-center gap-1.5">
          <span class="truncate text-sm text-muted-foreground">
            {{ instanceName }}
          </span>
          <Badge v-if="community" variant="community">
            {{ $t("settings.provider_community") }}
          </Badge>
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-haspopup="menu"
        :aria-label="$t('more_options')"
        @click="openMenu"
      >
        <MoreVertical class="size-5" />
      </Button>
    </header>
    <div class="relative min-h-0 flex-1">
      <iframe
        v-if="pageDocument && !left"
        ref="frame"
        :key="pageDocument.token"
        class="absolute inset-0 size-full border-0"
        sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox"
        allow="clipboard-write"
        referrerpolicy="no-referrer"
        :title="label"
        :srcdoc="pageDocument.html"
      ></iframe>
      <Empty v-else-if="left || failed" class="h-full border-none">
        <EmptyHeader>
          <EmptyTitle>
            {{ $t(left ? "provider_pages.left" : "provider_pages.failed") }}
          </EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button @click="load">{{ $t("reload") }}</Button>
        </EmptyContent>
      </Empty>
      <div v-else class="flex h-full items-center justify-center">
        <Spinner class="size-6" />
      </div>
    </div>
    <ProviderPagePickerDialog
      v-if="pickRequest"
      :key="pickRequest.id"
      :open="picking"
      :domain="domain"
      :label="label"
      :media-types="pickRequest.mediaTypes"
      :multiple="pickRequest.multiple"
      @done="pickRequest.finish"
    />
  </section>
</template>

<script setup lang="ts">
import ProviderIcon from "@/components/ProviderIcon.vue";
import ProviderPagePickerDialog from "@/components/ProviderPagePickerDialog.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { getEventPosition } from "@/composables/useHoldToOpenMenu";
import {
  connectPageBridge,
  type PickOptions,
} from "@/helpers/provider-page/bridge";
import {
  buildPageDocument,
  PAGE_ORIGIN,
  type PageDocument,
  readPageTheme,
} from "@/helpers/provider-page/document";
import { relayPageRequest } from "@/helpers/provider-page/relay";
import { isCommunityProvider } from "@/helpers/provider_config";
import {
  navigateFromPage,
  openItemFromPage,
  openProviderPage,
  openProviderPageWindow,
  PROVIDER_PAGE_ROUTE,
  routePagePath,
} from "@/helpers/provider_pages";
import { api } from "@/plugins/api";
import { eventbus } from "@/plugins/eventbus";
import { ExternalLink, MoreVertical, RotateCw } from "@lucide/vue";
import {
  computed,
  markRaw,
  onBeforeUnmount,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from "vue";
import { useRoute } from "vue-router";

const route = useRoute();

const instanceId = computed(() => String(route.params.instanceId));
const pagePath = computed(() => routePagePath(route));

const manifest = computed(() => api.getProviderManifest(instanceId.value));
const domain = computed(() => api.providers[instanceId.value]?.domain);
const label = computed(
  () => manifest.value?.page?.label || manifest.value?.name || instanceId.value,
);
const instanceName = computed(
  () => api.providers[instanceId.value]?.name.trim() || manifest.value?.name,
);
const community = computed(() => isCommunityProvider(manifest.value));

const frame = useTemplateRef<HTMLIFrameElement>("frame");
const pageDocument = ref<PageDocument>();
const title = ref("");
const left = ref(false);
const failed = ref(false);
let loading: AbortController | undefined;
// each request gets a dialog of its own, so its search starts from the
// request's media types even while the previous one is still closing
const pickRequest = shallowRef<
  PickOptions & { id: number; finish: (uris: string[]) => void }
>();
const picking = ref(false);
let pickCount = 0;

const load = async function () {
  loading?.abort();
  const controller = (loading = new AbortController());
  pageDocument.value = undefined;
  title.value = "";
  left.value = false;
  failed.value = false;
  const path = pagePath.value;
  try {
    const response = await relayPageRequest(
      instanceId.value,
      {
        url: `${PAGE_ORIGIN}/${path}`,
        method: "GET",
        headers: { accept: "text/html" },
        body: null,
      },
      controller.signal,
    );
    if (!response.ok) throw new Error(`The page answered ${response.status}`);
    const html = await response.text();
    if (controller.signal.aborted) return;
    pageDocument.value = buildPageDocument(html, path, readPageTheme());
  } catch {
    if (!controller.signal.aborted) failed.value = true;
  }
};

const pick = (options: PickOptions, signal: AbortSignal) =>
  new Promise<string[]>((resolve) => {
    const finish = (uris: string[]) => {
      signal.removeEventListener("abort", cancel);
      picking.value = false;
      resolve(uris);
    };
    const cancel = () => finish([]);
    signal.addEventListener("abort", cancel);
    pickRequest.value = { ...options, id: ++pickCount, finish };
    picking.value = true;
  });

const openMenu = function (evt: MouseEvent) {
  // a click from the keyboard carries no coordinates, so the menu opens
  // against the button itself
  const { x, y } = getEventPosition(evt);
  const trigger =
    x || y
      ? undefined
      : (evt.currentTarget as HTMLElement | null)?.getBoundingClientRect();
  eventbus.emit("contextmenu", {
    items: [
      {
        label: "provider_pages.open_in_window",
        icon: markRaw(ExternalLink),
        action: () =>
          void openProviderPageWindow(instanceId.value, pagePath.value),
      },
      { label: "reload", icon: markRaw(RotateCw), action: () => void load() },
    ],
    posX: trigger ? trigger.left : x,
    posY: trigger ? trigger.bottom : y,
  });
};

watch(
  [instanceId, pagePath],
  () => {
    // the route moves on before the view is gone
    if (route.name === PROVIDER_PAGE_ROUTE) void load();
  },
  { immediate: true },
);

// the bridge serves one frame, from before its page loads until it is gone
watch(frame, (element, _old, onCleanup) => {
  if (!element || !pageDocument.value) return;
  onCleanup(
    connectPageBridge(element, pageDocument.value.token, {
      instanceId: instanceId.value,
      label: () => label.value,
      open: (path) => void openProviderPage(instanceId.value, path),
      openWindow: (path) => void openProviderPageWindow(instanceId.value, path),
      setTitle: (text) => (title.value = text),
      openItem: openItemFromPage,
      navigate: navigateFromPage,
      pick,
      left: () => (left.value = true),
    }),
  );
});

onBeforeUnmount(() => loading?.abort());
</script>
