import type { MusicAssistantApi } from "@/plugins/api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDiagnosticsDownload } from "./useDiagnosticsDownload";

const { apiMock, saveFileMock } = vi.hoisted(() => ({
  apiMock: { sendCommand: vi.fn<MusicAssistantApi["sendCommand"]>() },
  saveFileMock: vi.fn<(blob: Blob, filename: string) => void>(),
}));

vi.mock("@/plugins/api", () => ({ api: apiMock }));
vi.mock("@/helpers/save_file", () => ({ saveFile: saveFileMock }));

describe("useDiagnosticsDownload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T21:07:09.123Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves the diagnostics with the log tail as a dated JSON file", async () => {
    apiMock.sendCommand.mockResolvedValue({ server: "info" } as never);
    const { downloading, downloadDiagnostics } = useDiagnosticsDownload();

    const download = downloadDiagnostics();
    expect(downloading.value).toBe(true);
    await download;

    expect(apiMock.sendCommand).toHaveBeenCalledExactlyOnceWith(
      "diagnostics/get",
      { include_log_tail: true },
    );
    const [blob, filename] = saveFileMock.mock.calls[0];
    expect(filename).toBe("music-assistant-diagnostics-2026-12-01-210709.json");
    expect(blob.type).toBe("application/json");
    expect(JSON.parse(await blob.text())).toEqual({ server: "info" });
    expect(downloading.value).toBe(false);
  });

  // the api layer tells the user why the command failed
  it("saves nothing when the server does not hand the diagnostics over", async () => {
    apiMock.sendCommand.mockRejectedValue(new Error("refused"));
    const { downloading, downloadDiagnostics } = useDiagnosticsDownload();

    await downloadDiagnostics();

    expect(saveFileMock).not.toHaveBeenCalled();
    expect(downloading.value).toBe(false);
  });
});
