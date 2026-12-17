import { saveFile } from "@/helpers/save_file";
import { api } from "@/plugins/api";
import { ref } from "vue";

/**
 * Download the diagnostics report of the server, with the tail of its log, as a
 * JSON file to attach to a problem report.
 */
export function useDiagnosticsDownload() {
  const downloading = ref(false);

  const downloadDiagnostics = async () => {
    downloading.value = true;
    try {
      const report = await api.sendCommand<Record<string, unknown>>(
        "diagnostics/get",
        { include_log_tail: true },
      );
      const timestamp = new Date()
        .toISOString()
        .slice(0, 19)
        .replace("T", "-")
        .replaceAll(":", "");
      saveFile(
        new Blob([JSON.stringify(report, null, 2)], {
          type: "application/json",
        }),
        `music-assistant-diagnostics-${timestamp}.json`,
      );
    } catch {
      // a failed command is already reported by the api layer
    } finally {
      downloading.value = false;
    }
  };

  return { downloading, downloadDiagnostics };
}
