import {
  getListedPlayerConfigs,
  getPlayerConfigPage,
  getPlayerName,
  getPlayerSetupLabel,
  isGroupSettingsEntry,
  playerBelongsToProviders,
} from "@/helpers/player_config";
import type { MusicAssistantApi } from "@/plugins/api";
import {
  type Player,
  PlayerType,
  ProviderType,
} from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { outputProtocol } from "../../tests/fixtures/outputProtocol";
import { playerConfig } from "../../tests/fixtures/playerConfig";
import { providerInstance } from "../../tests/fixtures/providerInstance";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getPlayerConfigs: vi.fn<MusicAssistantApi["getPlayerConfigs"]>(),
    getProvider: vi.fn<MusicAssistantApi["getProvider"]>(),
    // the players that registered, which is where a player without a name of
    // its own gets the one its provider reports
    players: {} as Record<string, Partial<Player>>,
  },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));

describe("getPlayerName", () => {
  beforeEach(() => {
    apiMock.players = {};
  });

  it("prefers the name the user gave the player", () => {
    apiMock.players = { kitchen: { name: "Kitchen speaker" } };

    expect(
      getPlayerName(
        playerConfig({ name: "Attic", default_name: "Chromecast" }),
      ),
    ).toBe("Attic");
  });

  it("falls back on the name the registered player goes by", () => {
    apiMock.players = { kitchen: { name: "Kitchen speaker" } };

    expect(getPlayerName(playerConfig({ default_name: "Chromecast" }))).toBe(
      "Kitchen speaker",
    );
  });

  it("falls back on the default name for a player that is not registered", () => {
    // a player that is switched off is unregistered, and the configuration is
    // all there is left to name it by
    expect(getPlayerName(playerConfig({ default_name: "Chromecast" }))).toBe(
      "Chromecast",
    );
  });

  it("falls back on the player id when nothing names it", () => {
    expect(getPlayerName(playerConfig({ default_name: null }))).toBe("kitchen");
  });
});

describe("getPlayerSetupLabel", () => {
  it("uses the required setup state even without an optional setup flow", () => {
    expect(
      getPlayerSetupLabel({
        needs_setup: true,
        has_setup_flow: false,
      }),
    ).toBe("configure_player");
  });

  it("only offers optional reconfiguration when the player supports it", () => {
    expect(
      getPlayerSetupLabel({
        needs_setup: false,
        has_setup_flow: true,
      }),
    ).toBe("reconfigure_player");
    expect(
      getPlayerSetupLabel({
        needs_setup: false,
        has_setup_flow: false,
      }),
    ).toBeUndefined();
  });
});

describe("getListedPlayerConfigs", () => {
  it("lists every player config, unavailable and disabled ones included", async () => {
    const kitchen = playerConfig({ player_id: "kitchen", enabled: false });
    const office = playerConfig({ player_id: "office" });
    apiMock.getPlayerConfigs.mockResolvedValue([kitchen, office]);

    expect(await getListedPlayerConfigs()).toEqual([kitchen, office]);
    // the server lists every player by default
    expect(apiMock.getPlayerConfigs).toHaveBeenCalledWith();
  });
});

describe("playerBelongsToProviders", () => {
  beforeEach(() => {
    apiMock.players = {};
    apiMock.getProvider.mockImplementation((id) =>
      id.startsWith("airplay")
        ? providerInstance({ domain: "airplay", type: ProviderType.PLAYER })
        : providerInstance({ domain: "chromecast", type: ProviderType.PLAYER }),
    );
  });

  it("claims the players of the given provider instances", () => {
    const config = playerConfig({ provider: "chromecast--1" });

    expect(playerBelongsToProviders(config, ["chromecast--1"])).toBe(true);
    expect(playerBelongsToProviders(config, ["airplay--1"])).toBe(false);
  });

  it("claims the players that play through a protocol a given provider offers", () => {
    apiMock.players = {
      kitchen: {
        output_protocols: [outputProtocol({ protocol_domain: "airplay" })],
      },
    };

    expect(
      playerBelongsToProviders(
        playerConfig({ player_id: "kitchen", provider: "chromecast--1" }),
        ["airplay--1"],
      ),
    ).toBe(true);
  });

  it("claims no player whose own provider is not loaded", () => {
    apiMock.getProvider.mockReturnValue(undefined);

    expect(
      playerBelongsToProviders(playerConfig({ provider: "chromecast--1" }), [
        "chromecast--1",
      ]),
    ).toBe(false);
  });
});

describe("getPlayerConfigPage", () => {
  it.each([
    ["protocol_general", "outputs"],
    ["protocol_airplay", "outputs"],
    ["player_controls", "controls"],
    ["generic", "player"],
    ["announcements", "player"],
    ["audio_sources", "player"],
  ])("shows an entry of category %s on the %s page", (category, page) => {
    expect(getPlayerConfigPage({ category }, { type: PlayerType.PLAYER })).toBe(
      page,
    );
  });

  it.each([
    ["protocol_general", "player"],
    ["protocol_sync_group", "player"],
    ["player_controls", "controls"],
    ["generic", "player"],
  ])(
    "shows an entry of category %s of a group on the %s page",
    (category, page) => {
      expect(
        getPlayerConfigPage({ category }, { type: PlayerType.GROUP }),
      ).toBe(page);
    },
  );
});

describe("isGroupSettingsEntry", () => {
  const nativeOutput = outputProtocol({
    output_protocol_id: "native",
    is_native: true,
    protocol_domain: "sync_group",
  });

  it("takes the entries of the native output of a group as its own settings", () => {
    expect(
      isGroupSettingsEntry(
        { category: "protocol_sync_group" },
        { type: PlayerType.GROUP, output_protocols: [nativeOutput] },
      ),
    ).toBe(true);
  });

  it.each(["protocol_general", "protocol_airplay", "generic"])(
    "leaves an entry of category %s of a group alone",
    (category) => {
      expect(
        isGroupSettingsEntry(
          { category },
          {
            type: PlayerType.GROUP,
            output_protocols: [nativeOutput, outputProtocol()],
          },
        ),
      ).toBe(false);
    },
  );

  it("leaves the native output of a group of a device ecosystem alone", () => {
    expect(
      isGroupSettingsEntry(
        { category: "protocol_chromecast" },
        {
          type: PlayerType.GROUP,
          output_protocols: [
            outputProtocol({
              is_native: true,
              output_protocol_id: "native",
              protocol_domain: "chromecast",
            }),
          ],
        },
      ),
    ).toBe(false);
  });

  it("leaves the native output of a player that is no group alone", () => {
    expect(
      isGroupSettingsEntry(
        { category: "protocol_airplay" },
        {
          type: PlayerType.PLAYER,
          output_protocols: [
            outputProtocol({ is_native: true, output_protocol_id: "native" }),
          ],
        },
      ),
    ).toBe(false);
  });
});
