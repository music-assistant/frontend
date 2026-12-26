import ShowPictureField from "@/components/ai-radio/ShowPictureField.vue";
import { MAX_CUSTOM_IMAGE_BYTES } from "@/helpers/customImage";
import { ApiCommandError } from "@/plugins/api/errors";
import { ImageType, type MediaItemImage } from "@/plugins/api/interfaces";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "vue-sonner";

const BASE64_DATA = "ZmFrZS1pbWFnZQ==";

const uploadedImage: MediaItemImage = {
  type: ImageType.THUMB,
  path: "custom_images/ai_radio.show-1.png",
  provider: "builtin",
  remotely_accessible: false,
};

const { setShowImage, removeShowImage } = vi.hoisted(() => ({
  setShowImage: vi.fn(),
  removeShowImage: vi.fn(),
}));

vi.mock("@/composables/ai-radio/useShows", () => ({
  useShows: () => ({ setShowImage, removeShowImage }),
}));
vi.mock("@/plugins/api", async () => {
  const { ApiCommandError } = await import("@/plugins/api/errors");
  return { default: {}, api: {}, ApiCommandError };
});
vi.mock("@/helpers/dspIR", () => ({
  readFileAsBase64: vi.fn(async () => "ZmFrZS1pbWFnZQ=="),
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

beforeEach(() => {
  vi.clearAllMocks();
  setShowImage.mockResolvedValue({ image: uploadedImage });
  removeShowImage.mockResolvedValue({ image: undefined });
});

describe("ShowPictureField", () => {
  it("refuses a file over the size limit before uploading", async () => {
    const wrapper = renderField();

    await pickFile(wrapper, oversizedFile());

    expect(errorText(wrapper)).toBe("image_too_large");
    expect(setShowImage).not.toHaveBeenCalled();
  });

  it("uploads the picked file and shows the new picture", async () => {
    const wrapper = renderField();

    await pickFile(wrapper, new File(["x"], "cover.png"));

    expect(setShowImage).toHaveBeenCalledWith("show-1", BASE64_DATA);
    expect(wrapper.emitted("update:image")).toEqual([[uploadedImage]]);
    expect(toast.success).toHaveBeenCalledWith("custom_image_updated");
  });

  it("shows the server's details inline when the upload is rejected", async () => {
    setShowImage.mockRejectedValue(
      new ApiCommandError(
        "Image exceeds the size limit",
        123,
        "Image exceeds the size limit",
      ),
    );
    const wrapper = renderField();

    await pickFile(wrapper, new File(["x"], "cover.png"));

    expect(errorText(wrapper)).toBe("Image exceeds the size limit");
    expect(wrapper.emitted("update:image")).toBeUndefined();
  });

  it("removes the picture of a show that has one", async () => {
    const wrapper = renderField(uploadedImage);

    await findButton(wrapper, "remove_custom_image")!.trigger("click");
    await flushPromises();

    expect(removeShowImage).toHaveBeenCalledWith("show-1");
    expect(wrapper.emitted("update:image")).toEqual([[undefined]]);
    expect(toast.success).toHaveBeenCalledWith("custom_image_removed");
  });

  it("offers no remove button for a show without a picture", () => {
    const wrapper = renderField();

    expect(findButton(wrapper, "remove_custom_image")).toBeUndefined();
  });
});

function renderField(image?: MediaItemImage) {
  return mount(ShowPictureField, {
    props: { stationId: "show-1", showName: "Pirate radio", image },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { ShowArtwork: true },
    },
  });
}

function oversizedFile(): File {
  const file = new File([new Uint8Array(1)], "big.jpg");
  Object.defineProperty(file, "size", { value: MAX_CUSTOM_IMAGE_BYTES + 1 });
  return file;
}

function errorText(wrapper: VueWrapper) {
  return wrapper.find("[role='alert']").text();
}

function findButton(wrapper: VueWrapper, text: string) {
  return wrapper.findAll("button").find((button) => button.text() === text);
}

async function pickFile(wrapper: VueWrapper, file: File) {
  const input = wrapper.get<HTMLInputElement>("input[type='file']");
  Object.defineProperty(input.element, "files", {
    value: [file],
    configurable: true,
  });
  await input.trigger("change");
  await flushPromises();
}
