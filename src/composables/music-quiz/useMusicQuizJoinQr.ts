import { renderQrCode } from "@/helpers/qr";
import { ref, toValue, watch, type MaybeRefOrGetter } from "vue";

/**
 * Draws the join link as a QR code on `qrCanvas` (bind it as a template ref),
 * again whenever the link or size changes. `qrError` is set while it cannot be drawn.
 */
export function useMusicQuizJoinQr(
  joinLink: MaybeRefOrGetter<string>,
  size: MaybeRefOrGetter<number>,
) {
  const qrCanvas = ref<HTMLCanvasElement | null>(null);
  const qrError = ref(false);

  watch(
    [qrCanvas, () => toValue(joinLink), () => toValue(size)],
    () => renderQr(),
    { immediate: true },
  );

  async function renderQr() {
    const link = toValue(joinLink);
    if (!qrCanvas.value || !link) return;
    try {
      await renderQrCode(qrCanvas.value, link, toValue(size));
      qrError.value = false;
    } catch (err) {
      console.error("Could not render Music Quiz join QR", err);
      qrError.value = true;
    }
  }

  return { qrCanvas, qrError };
}
