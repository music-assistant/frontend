import { ref } from "vue";

/** Whether the glyphs of the Material Design Icons font can be drawn. */
export const mdiFontState = ref<"loading" | "ready" | "failed">("loading");

let request: Promise<void> | undefined;

/** Load the Material Design Icons font, once, for the first icon that needs it. */
export const loadMdiFont = (): Promise<void> => (request ??= requestFont());

async function requestFont(): Promise<void> {
  try {
    await import("@mdi/font/css/materialdesignicons.css");
    const faces = await document.fonts.load('24px "Material Design Icons"');
    // no faces means the stylesheet did not arrive
    mdiFontState.value = faces.length > 0 ? "ready" : "failed";
  } catch {
    // MenuItemIcon draws a neutral icon instead
    mdiFontState.value = "failed";
  }
}
