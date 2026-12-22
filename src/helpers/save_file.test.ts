import { afterEach, describe, expect, it, vi } from "vitest";
import { saveFile } from "./save_file";

describe("saveFile", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("downloads the content under the name and releases it", () => {
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:report");
    const revokeObjectURL = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);
    const clicked: { href: string; download: string; inPage: boolean }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push({
        href: this.href,
        download: this.download,
        inPage: this.isConnected,
      });
    });
    const blob = new Blob(["{}"], { type: "application/json" });

    saveFile(blob, "report.json");

    expect(createObjectURL).toHaveBeenCalledExactlyOnceWith(blob);
    expect(clicked).toEqual([
      { href: "blob:report", download: "report.json", inPage: true },
    ]);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:report");
    expect(document.querySelector("a[download]")).toBeNull();
  });
});
