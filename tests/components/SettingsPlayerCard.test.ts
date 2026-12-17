import type { MusicAssistantApi } from "@/plugins/api";
import type { Player, PlayerConfig } from "@/plugins/api/interfaces";
import { webPlayer } from "@/plugins/web_player";
import { mount } from "@vue/test-utils";
import type { DirectiveBinding } from "vue";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    players: {} as Record<string, Partial<Player>>,
    getProviderManifest: vi.fn<MusicAssistantApi["getProviderManifest"]>(),
  },
}));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
}));

import SettingsPlayerCard from "@/components/SettingsPlayerCard.vue";

const playerConfig = {
  enabled: true,
  name: "Kitchen",
  default_name: null,
  player_id: "kitchen",
  provider: "test",
  values: {},
} as PlayerConfig;

// the long-press directive is registered by a plugin the test skips, so a
// stand-in captures the handler bound to it
let holdHandler: (event: Event) => void;

function mountCard(configOverrides: Partial<PlayerConfig> = {}) {
  return mount(SettingsPlayerCard, {
    props: { playerConfig: { ...playerConfig, ...configOverrides } },
    global: {
      mocks: { $t: (key: string) => key },
      directives: {
        hold: {
          mounted: (_el: Element, binding: DirectiveBinding) => {
            holdHandler = binding.value;
          },
        },
      },
      stubs: {
        PlayerIcon: true,
        ProtocolChip: true,
      },
    },
  });
}

describe("SettingsPlayerCard", () => {
  beforeEach(() => {
    apiMock.getProviderManifest.mockReturnValue(undefined);
    webPlayer.player_id = null;
  });

  it("relays PlayerSetupWarning's click through to its own setup event", async () => {
    apiMock.players = {
      kitchen: {
        player_id: "kitchen",
        available: false,
        needs_setup: true,
        output_protocols: [],
      },
    };
    const wrapper = mountCard();

    const setupButton = wrapper
      .findAll("button")
      .find((b) => b.text() === "settings.start_setup");
    expect(setupButton).toBeTruthy();

    await setupButton!.trigger("click");

    expect(wrapper.emitted("setup")).toEqual([[playerConfig]]);
  });

  it("bubbles a click on the warning badge up to its own click event", async () => {
    apiMock.players = {
      kitchen: {
        player_id: "kitchen",
        available: false,
        needs_setup: true,
        output_protocols: [],
      },
    };
    const wrapper = mountCard();

    await wrapper.find('[data-slot="badge"]').trigger("click");

    expect(wrapper.emitted("click")).toEqual([[playerConfig]]);
  });

  it("does not dim a needs-setup card the way it dims a merely unavailable one", () => {
    apiMock.players = {
      kitchen: {
        player_id: "kitchen",
        available: false,
        needs_setup: true,
        output_protocols: [],
      },
    };
    const wrapper = mountCard();

    expect(wrapper.classes()).not.toContain("player-unavailable");
  });

  it("dims a card that is unavailable without needing setup", () => {
    apiMock.players = {
      kitchen: {
        player_id: "kitchen",
        available: false,
        needs_setup: false,
        output_protocols: [],
      },
    };
    const wrapper = mountCard();

    expect(wrapper.classes()).toContain("player-unavailable");
  });

  it("names why a player needs setup in its setup warning", () => {
    apiMock.players = {
      kitchen: {
        player_id: "kitchen",
        available: false,
        needs_setup: true,
        setup_reason: "password_required",
        output_protocols: [],
      },
    };
    const wrapper = mountCard();

    expect(wrapper.text()).toContain("Password required");
    expect(wrapper.text()).not.toContain("settings.player_needs_setup");
  });

  it("calls a player whose provider is not installed not available", () => {
    apiMock.players = {
      kitchen: {
        player_id: "kitchen",
        available: false,
        needs_setup: false,
        setup_reason: "provider_not_installed",
        output_protocols: [],
      },
    };
    const wrapper = mountCard();

    expect(wrapper.get('[data-testid="player-setup-reason"]').text()).toBe(
      "This player is not (yet) available",
    );
  });

  it("names no reason for a disabled player", () => {
    apiMock.players = {
      kitchen: {
        player_id: "kitchen",
        available: false,
        needs_setup: false,
        setup_reason: "provider_not_installed",
        output_protocols: [],
      },
    };
    const wrapper = mountCard({ enabled: false });

    expect(wrapper.find('[data-testid="player-setup-reason"]').exists()).toBe(
      false,
    );
  });

  it("dims a disabled card even when the player is available", () => {
    apiMock.players = {
      kitchen: {
        player_id: "kitchen",
        available: true,
        needs_setup: false,
        output_protocols: [],
      },
    };
    const wrapper = mountCard({ enabled: false });

    expect(wrapper.classes()).toContain("player-disabled");
  });

  it("marks a player that is hidden in the user interface", () => {
    apiMock.players = {
      kitchen: {
        available: true,
        hide_in_ui: true,
        output_protocols: [],
      },
    };
    const wrapper = mountCard();

    expect(
      wrapper.get('[data-testid="player-hidden"]').attributes("aria-label"),
    ).toBe("This player is hidden in the user interface");
  });

  it("does not mark a player that is shown", () => {
    apiMock.players = {
      kitchen: { available: true, hide_in_ui: false, output_protocols: [] },
    };
    const wrapper = mountCard();

    expect(wrapper.find('[data-testid="player-hidden"]').exists()).toBe(false);
  });

  it("opens the player from its name, a button the keyboard can reach", async () => {
    apiMock.players = {
      kitchen: { available: true, needs_setup: false, output_protocols: [] },
    };
    const wrapper = mountCard();
    const name = wrapper.get('[data-testid="player-open"]');

    expect(name.element.tagName).toBe("BUTTON");
    await name.trigger("click");

    expect(wrapper.emitted("click")).toEqual([[playerConfig]]);
  });

  it("emits menu and suppresses the native menu on right-click", () => {
    apiMock.players = {
      kitchen: { available: true, needs_setup: false, output_protocols: [] },
    };
    const wrapper = mountCard();
    const event = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      button: 2,
    });

    wrapper.element.dispatchEvent(event);

    expect(wrapper.emitted("menu")).toEqual([[event, playerConfig]]);
    expect(event.defaultPrevented).toBe(true);
  });

  it("emits menu on long-press", () => {
    apiMock.players = {
      kitchen: { available: true, needs_setup: false, output_protocols: [] },
    };
    const wrapper = mountCard();
    const event = new Event("touchstart");

    holdHandler(event);

    expect(wrapper.emitted("menu")).toEqual([[event, playerConfig]]);
  });

  it("swallows the click that follows a long-press instead of opening", async () => {
    apiMock.players = {
      kitchen: { available: true, needs_setup: false, output_protocols: [] },
    };
    const wrapper = mountCard();

    holdHandler(new Event("touchstart"));
    await wrapper.trigger("click");
    expect(wrapper.emitted("click")).toBeUndefined();

    await wrapper.trigger("click");
    expect(wrapper.emitted("click")).toEqual([[playerConfig]]);
  });

  it("labels the player of this device next to its real name", () => {
    apiMock.players = {
      kitchen: {
        player_id: "kitchen",
        available: true,
        needs_setup: false,
        output_protocols: [],
      },
    };
    webPlayer.player_id = "kitchen";
    const wrapper = mountCard();

    expect(wrapper.get(".player-name").text()).toContain("Kitchen");
    expect(wrapper.get(".player-device-badge-label").text()).toBe(
      "this_device",
    );
  });
});
