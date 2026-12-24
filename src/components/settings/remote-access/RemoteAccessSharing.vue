<template>
  <div class="grid grid-cols-2 gap-4 max-[1160px]:grid-cols-1">
    <Card>
      <CardHeader class="flex items-center gap-2">
        <IdCard class="size-7 text-primary" />
        <CardTitle>{{ $t("settings.remote_access_your_id") }}</CardTitle>
      </CardHeader>
      <CardContent>
        <p class="mb-4 text-sm leading-normal text-foreground/70">
          {{ $t("settings.remote_access_id_explanation") }}
        </p>
        <div
          class="flex items-center gap-3 max-[500px]:flex-col max-[500px]:items-stretch max-[500px]:gap-2"
        >
          <SegmentedCodeInput
            readonly
            class="min-w-0 flex-1"
            :model-value="remoteIdParts"
            :layout="remoteIdLayout"
          />
          <Button
            variant="ghost"
            size="icon-sm"
            class="shrink-0 text-primary max-[500px]:self-end"
            :title="$t('settings.remote_access_copy_id')"
            :aria-label="$t('settings.remote_access_copy_id')"
            @click="copyRemoteId"
          >
            <Copy class="size-4" />
          </Button>
        </div>
      </CardContent>
    </Card>

    <Card>
      <CardHeader class="flex items-center gap-2">
        <QrCode class="size-7 text-primary" />
        <CardTitle>{{ $t("settings.remote_access_qr_code") }}</CardTitle>
      </CardHeader>
      <CardContent>
        <p class="mb-4 text-sm leading-normal text-foreground/70">
          {{ $t("settings.remote_access_qr_code_description") }}
        </p>
        <div class="flex items-center">
          <img
            v-if="qrCodeDataUrl"
            :src="qrCodeDataUrl"
            alt="Remote ID QR Code"
            class="size-40 rounded-lg bg-white p-2 shadow-md"
          />
          <Spinner v-else class="size-8 text-primary" />
        </div>
      </CardContent>
    </Card>
  </div>
</template>

<script setup lang="ts">
import SegmentedCodeInput from "@/components/SegmentedCodeInput.vue";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { REMOTE_ID_GROUPS, splitCode } from "@/helpers/segmented_code";
import { copyToClipboard } from "@/helpers/utils";
import { Copy, IdCard, QrCode } from "@lucide/vue";
import QRCode from "qrcode";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { toast } from "vue-sonner";

const props = defineProps<{ remoteId: string }>();
const { t } = useI18n();
const remoteIdLayout = REMOTE_ID_GROUPS.map((length) => ({ length }));
const remoteIdParts = computed(() =>
  splitCode(props.remoteId, REMOTE_ID_GROUPS),
);
const qrCodeDataUrl = ref<string | null>(null);

const copyRemoteId = async () => {
  if (!props.remoteId) return;

  // Format with dashes for user-friendly sharing
  const formattedId = remoteIdParts.value.join("-");
  const success = await copyToClipboard(formattedId);
  if (success) {
    toast.success(t("settings.remote_access_id_copied"));
  } else {
    toast.error(t("settings.remote_access_error_copy"));
  }
};

const generateQrCode = async (remoteId: string) => {
  if (!remoteId) {
    qrCodeDataUrl.value = null;
    return;
  }

  try {
    // Generate QR code with the remote ID
    // The QR code contains a URL that will auto-fill the remote ID on the login page
    const qrData = `https://app.music-assistant.io/?remote_id=${remoteId}`;
    qrCodeDataUrl.value = await QRCode.toDataURL(qrData, {
      width: 200,
      margin: 2,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    });
  } catch (error) {
    console.error("Error generating QR code:", error);
    qrCodeDataUrl.value = null;
  }
};

watch(
  () => props.remoteId,
  (remoteId) => {
    if (remoteId) {
      generateQrCode(remoteId);
    } else {
      qrCodeDataUrl.value = null;
    }
  },
  { immediate: true },
);
</script>
