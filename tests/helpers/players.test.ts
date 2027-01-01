import {
  canBeGroupMember,
  canEditPlayerGroup,
  canHidePlayer,
  getAppProtocolName,
  getGroupedWithLabel,
  getGroupedWithPlayerId,
  getPlayerDisplayName,
  getPlayerGroupMemberCount,
  getPlayerIcon,
  getPlayerName,
  getPlayerSetupReason,
  getSourceLabel,
  getSyncedPlayerCount,
  getWebPlayerName,
  groupControlsMemberVisible,
  groupSettingsMemberVisible,
  isBuiltinPlayer,
  isPlayerGrouped,
  isSelectablePlayer,
  playerVisible,
  resolvePlayer,
} from "@/helpers/players";
import {
  IdentifierType,
  type OutputProtocol,
  PlaybackState,
  type Player,
  PlayerFeature,
  type PlayerProtocolInfo,
  type PlayerSource,
  PlayerType,
  ProtocolRole,
  type ProviderManifest,
  type User,
  UserRole,
} from "@/plugins/api/interfaces";
import { DEVICE_TYPE_ICONS, getLucideIcon } from "@/helpers/icon";
import { api } from "@/plugins/api";
import { store } from "@/plugins/store";
import { webPlayer } from "@/plugins/web_player";
import { user } from "../fixtures/user";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/api", () => ({
  api: { players: {}, providerManifests: {} },
}));

vi.mock("@/plugins/store", () => ({
  store: {
    companionPlayerId: undefined,
    currentUser: undefined,
    deviceType: "phone",
  },
}));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: { player_id: null },
  WebPlayerMode: {},
}));

function createPlayer(overrides: Partial<Player> = {}): Player {
  return {
    player_id: "player",
    provider: "test",
    type: PlayerType.PLAYER,
    name: "Player",
    available: true,
    device_info: {
      model: "Test",
      manufacturer: "Test",
      software_version: null,
      model_id: null,
      manufacturer_id: null,
      identifiers: {
        [IdentifierType.MAC_ADDRESS]: "",
        [IdentifierType.SERIAL_NUMBER]: "",
        [IdentifierType.UUID]: "",
        [IdentifierType.IP_ADDRESS]: "",
        [IdentifierType.UNKNOWN]: "",
      },
    },
    supported_features: [],
    can_group_with: [],
    enabled: true,
    group_members: [],
    static_group_members: [],
    source_list: [],
    sound_mode_list: [],
    options: [],
    group_volume: null,
    group_volume_muted: null,
    hide_in_ui: false,
    private: false,
    icon: "speaker",
    power_control: "power",
    volume_control: "volume",
    mute_control: "mute",
    needs_setup: false,
    has_setup_flow: false,
    setup_reason: null,
    legacy_ids: [],
    protocols: [],
    playback_state: PlaybackState.IDLE,
    output_protocols: [],
    active_output_protocol: null,
    elapsed_time: null,
    elapsed_time_last_updated: null,
    current_media: null,
    powered: null,
    volume_level: null,
    volume_muted: null,
    active_source: null,
    active_sound_mode: null,
    active_group: null,
    synced_to: null,
    sleep_timer_expires_at: null,
    sleep_timer_mode: null,
    active_source_audio: null,
    ...overrides,
  };
}

function createOutputProtocol(
  overrides: Partial<OutputProtocol> = {},
): OutputProtocol {
  return {
    output_protocol_id: "native",
    name: "Native",
    is_native: true,
    protocol_domain: "test",
    priority: 0,
    available: true,
    derived_from: null,
    ...overrides,
  };
}

function createAdminUser(playerFilter: string[]): User {
  return user({
    user_id: "admin",
    username: "admin",
    role: UserRole.ADMIN,
    player_filter: playerFilter,
  });
}

beforeEach(() => {
  api.players = {};
  store.companionPlayerId = undefined;
  store.currentUser = undefined;
  webPlayer.player_id = null;
});

describe("isBuiltinPlayer", () => {
  it("matches the web player of this browser", () => {
    const player = createPlayer({ player_id: "local-web-player" });
    webPlayer.player_id = player.player_id;

    expect(isBuiltinPlayer(player)).toBe(true);
  });

  it("matches the companion player of this app", () => {
    const player = createPlayer({ player_id: "local-companion-player" });
    store.companionPlayerId = player.player_id;

    expect(isBuiltinPlayer(player)).toBe(true);
  });

  it("matches a player that streams to the web player", () => {
    const player = createPlayer({
      output_protocols: [
        createOutputProtocol(),
        createOutputProtocol({ output_protocol_id: "local-web-player" }),
      ],
    });
    webPlayer.player_id = "local-web-player";

    expect(isBuiltinPlayer(player)).toBe(true);
  });

  it("matches a player that streams to the companion player", () => {
    const player = createPlayer({
      output_protocols: [
        createOutputProtocol({ output_protocol_id: "local-companion-player" }),
      ],
    });
    store.companionPlayerId = "local-companion-player";

    expect(isBuiltinPlayer(player)).toBe(true);
  });

  it("does not match a player of another device", () => {
    const player = createPlayer({
      player_id: "remote-player",
      output_protocols: [],
    });
    webPlayer.player_id = "local-web-player";
    store.companionPlayerId = "local-companion-player";

    expect(isBuiltinPlayer(player)).toBe(false);
  });
});

describe("getPlayerDisplayName", () => {
  it("names the built-in player after this device", () => {
    const player = createPlayer({ name: "Marcel's Mac (Chrome)" });
    webPlayer.player_id = player.player_id;

    expect(getPlayerDisplayName(player)).toBe("This device");
  });

  it("keeps the name of a player of another device", () => {
    expect(getPlayerDisplayName(createPlayer({ name: "Kitchen" }))).toBe(
      "Kitchen",
    );
  });
});

describe("getPlayerIcon", () => {
  it("shows the device icon for this device with the default icon", () => {
    const player = createPlayer();
    webPlayer.player_id = player.player_id;

    expect(getPlayerIcon(player)).toBe(DEVICE_TYPE_ICONS.phone);
  });

  it("shows the icon the user picked for this device", () => {
    const player = createPlayer({ icon: "headphones" });
    webPlayer.player_id = player.player_id;

    expect(getPlayerIcon(player)).toBe(getLucideIcon("headphones"));
  });

  it("shows the player icon for a player of another device", () => {
    expect(getPlayerIcon(createPlayer({ icon: "headphones" }))).toBe(
      getLucideIcon("headphones"),
    );
  });
});

describe("getPlayerName", () => {
  it("names the built-in player after this device", () => {
    const player = createPlayer({ name: "Marcel's Mac (Chrome)" });
    webPlayer.player_id = player.player_id;

    expect(getPlayerName(player)).toBe("This device");
  });

  it("counts the available players synced to the built-in player", () => {
    const player = createPlayer({
      group_members: ["player", "office", "patio"],
    });
    api.players = {
      office: createPlayer({ player_id: "office" }),
      patio: createPlayer({ player_id: "patio", available: false }),
    };
    webPlayer.player_id = player.player_id;

    expect(getPlayerName(player)).toBe("This device +1");
  });

  it("truncates a long name", () => {
    expect(getPlayerName(createPlayer({ name: "Living room" }), 6)).toBe(
      "Living...",
    );
  });
});

describe("getSyncedPlayerCount", () => {
  it("counts the available players synced to a speaker", () => {
    api.players = {
      office: createPlayer({ player_id: "office" }),
      patio: createPlayer({ player_id: "patio" }),
    };
    const player = createPlayer({
      group_members: ["player", "office", "patio"],
    });

    expect(getSyncedPlayerCount(player)).toBe(2);
  });

  it("leaves out synced players that are unavailable", () => {
    api.players = {
      office: createPlayer({ player_id: "office" }),
      patio: createPlayer({ player_id: "patio", available: false }),
    };
    const player = createPlayer({
      group_members: ["player", "office", "patio"],
    });

    expect(getSyncedPlayerCount(player)).toBe(1);
  });

  it("is 0 for a group player", () => {
    api.players = { office: createPlayer({ player_id: "office" }) };
    const group = createPlayer({
      type: PlayerType.GROUP,
      group_members: ["office"],
    });

    expect(getSyncedPlayerCount(group)).toBe(0);
  });
});

describe("getWebPlayerName", () => {
  const MAC_CHROME =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
  const IPHONE_SAFARI =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const originalUserAgent = Object.getOwnPropertyDescriptor(
    navigator,
    "userAgent",
  );

  function emulate(userAgent: string, installed = false) {
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      value: userAgent,
    });
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: installed && query === "(display-mode: standalone)",
    }));
  }

  afterEach(() => {
    if (originalUserAgent) {
      Object.defineProperty(navigator, "userAgent", originalUserAgent);
    } else {
      Reflect.deleteProperty(navigator, "userAgent");
    }
    vi.unstubAllGlobals();
  });

  it("names the player after the first name of its owner", () => {
    emulate(MAC_CHROME);

    expect(
      getWebPlayerName(user({ display_name: "Marcel van der Veldt" })),
    ).toBe("Marcel's Mac (Chrome)");
  });

  it("falls back to the username without a display name", () => {
    emulate(MAC_CHROME);

    expect(
      getWebPlayerName(user({ display_name: null, username: "marcel" })),
    ).toBe("marcel's Mac (Chrome)");
  });

  it("names an installed app after the app instead of the browser", () => {
    emulate(IPHONE_SAFARI, true);

    expect(getWebPlayerName(user({ display_name: "Marcel" }))).toBe(
      "Marcel's iPhone (App)",
    );
  });

  it("keeps the device name without a known owner", () => {
    emulate(MAC_CHROME);

    expect(getWebPlayerName(undefined)).toBe("Web (Chrome on Mac)");
  });
});

describe("getGroupedWithPlayerId", () => {
  it("prefers the group player over the player it is synced to", () => {
    expect(
      getGroupedWithPlayerId(
        createPlayer({ active_group: "group", synced_to: "leader" }),
      ),
    ).toBe("group");
    expect(getGroupedWithPlayerId(createPlayer({ synced_to: "leader" }))).toBe(
      "leader",
    );
  });

  it("gives nothing for an ungrouped player", () => {
    expect(getGroupedWithPlayerId(createPlayer())).toBeUndefined();
  });
});

describe("getGroupedWithLabel", () => {
  it("names the player it plays along with", () => {
    api.players = {
      leader: createPlayer({ player_id: "leader", name: "Living room" }),
    };

    expect(getGroupedWithLabel(createPlayer({ synced_to: "leader" }))).toBe(
      "Grouped with Living room",
    );
  });

  it("gives nothing when that player is not known", () => {
    expect(
      getGroupedWithLabel(createPlayer({ active_group: "group" })),
    ).toBeUndefined();
  });
});

describe("playerVisible", () => {
  it("hides a disabled player", () => {
    expect(playerVisible(createPlayer({ enabled: false }))).toBe(false);
  });

  it("hides a synced player unless group childs are allowed", () => {
    const player = createPlayer({ synced_to: "leader-player" });

    expect(playerVisible(player)).toBe(false);
    expect(playerVisible(player, true)).toBe(true);
  });

  it("hides a group member unless group childs are allowed", () => {
    const player = createPlayer({ active_group: "group-player" });

    expect(playerVisible(player)).toBe(false);
    expect(playerVisible(player, true)).toBe(true);
  });

  it("hides an unavailable player", () => {
    expect(playerVisible(createPlayer({ available: false }))).toBe(false);
  });

  it("only shows a player that needs setup where setup can be launched", () => {
    const player = createPlayer({ available: false, needs_setup: true });

    expect(playerVisible(player)).toBe(false);
    expect(playerVisible(player, false, true)).toBe(true);
  });

  it("keeps an unavailable player hidden when it does not need setup", () => {
    const player = createPlayer({ available: false, needs_setup: false });

    expect(playerVisible(player, false, true)).toBe(false);
  });

  it("hides an unavailable player of this device", () => {
    const player = createPlayer({
      player_id: "local-web-player",
      available: false,
    });
    webPlayer.player_id = player.player_id;

    expect(playerVisible(player)).toBe(false);
  });

  it("hides a player that asks to be hidden", () => {
    expect(playerVisible(createPlayer({ hide_in_ui: true }))).toBe(false);
  });

  it("keeps a grouped player that asks to be hidden hidden", () => {
    const player = createPlayer({ synced_to: "leader", hide_in_ui: true });

    expect(playerVisible(player, true)).toBe(false);
  });

  it("lists an audio input only where sources are opted in", () => {
    const player = createPlayer({ type: PlayerType.SOURCE });

    expect(playerVisible(player)).toBe(false);
    expect(playerVisible(player, false, false, true)).toBe(true);
  });

  it.each([
    PlayerType.LIGHT,
    PlayerType.DISPLAY,
    PlayerType.VISUALIZER,
    PlayerType.CONTROLLER,
  ])("never lists an un-hidden %s player", (type) => {
    const player = createPlayer({ type, hide_in_ui: false });

    expect(playerVisible(player)).toBe(false);
    expect(playerVisible(player, true, true, true)).toBe(false);
  });

  it.each([PlayerType.PLAYER, PlayerType.MULTI_CHANNEL, PlayerType.GROUP])(
    "lists a %s player",
    (type) => {
      expect(playerVisible(createPlayer({ type }))).toBe(true);
    },
  );

  it("lists a hidden audio input only while it needs setup", () => {
    const player = createPlayer({
      type: PlayerType.SOURCE,
      hide_in_ui: true,
      available: false,
      needs_setup: true,
    });

    expect(playerVisible(player, false, true, true)).toBe(true);
    expect(
      playerVisible(
        { ...player, available: true, needs_setup: false },
        false,
        true,
        true,
      ),
    ).toBe(false);
  });

  it("keeps a hidden speaker that needs setup hidden", () => {
    const player = createPlayer({
      hide_in_ui: true,
      available: false,
      needs_setup: true,
    });

    expect(playerVisible(player, false, true)).toBe(false);
  });

  it("shows the hidden player of this device", () => {
    const player = createPlayer({
      player_id: "local-web-player",
      hide_in_ui: true,
    });
    webPlayer.player_id = player.player_id;

    expect(playerVisible(player)).toBe(true);
  });

  it("hides a player that the user filtered out", () => {
    store.currentUser = createAdminUser(["other-player"]);

    expect(playerVisible(createPlayer({ player_id: "player" }))).toBe(false);
  });

  it("shows a player that the user filter includes", () => {
    store.currentUser = createAdminUser(["player"]);

    expect(playerVisible(createPlayer({ player_id: "player" }))).toBe(true);
  });

  it("shows a player that the user filter names by an id it was known under before", () => {
    // a connected session keeps the filter it signed in with, also after the
    // server moved it to the player another one was merged into
    store.currentUser = createAdminUser(["absorbed"]);

    expect(
      playerVisible(
        createPlayer({ player_id: "player", legacy_ids: ["absorbed"] }),
      ),
    ).toBe(true);
  });

  it("shows all players when the user filter is empty", () => {
    store.currentUser = createAdminUser([]);

    expect(playerVisible(createPlayer({ player_id: "player" }))).toBe(true);
  });

  it("never filters out the web player of this browser", () => {
    const player = createPlayer({ player_id: "local-web-player" });
    webPlayer.player_id = player.player_id;
    store.currentUser = createAdminUser(["other-player"]);

    expect(playerVisible(player)).toBe(true);
  });
});

describe("groupSettingsMemberVisible", () => {
  it("shows the private web player owned by this browser", () => {
    const player = createPlayer({
      player_id: "local-web-player",
      hide_in_ui: true,
      private: true,
    });
    webPlayer.player_id = player.player_id;

    expect(groupSettingsMemberVisible(player)).toBe(true);
  });

  it("shows the private companion player owned by this app", () => {
    const player = createPlayer({
      player_id: "local-companion-player",
      hide_in_ui: true,
      private: true,
    });
    store.companionPlayerId = player.player_id;

    expect(groupSettingsMemberVisible(player)).toBe(true);
  });

  it("shows a hidden player, so it can still be grouped", () => {
    expect(groupSettingsMemberVisible(createPlayer({ hide_in_ui: true }))).toBe(
      true,
    );
  });

  it("keeps another device's private player out of the picker", () => {
    const player = createPlayer({
      player_id: "remote-web-player",
      hide_in_ui: true,
      private: true,
    });
    webPlayer.player_id = "local-web-player";

    expect(groupSettingsMemberVisible(player)).toBe(false);
  });

  it("shows a private player once its owner unhides it", () => {
    const player = createPlayer({
      player_id: "remote-web-player",
      private: true,
    });
    webPlayer.player_id = "local-web-player";

    expect(groupSettingsMemberVisible(player)).toBe(true);
  });
});

describe("groupControlsMemberVisible", () => {
  it("offers a player that is not hidden", () => {
    expect(groupControlsMemberVisible(createPlayer(), false)).toBe(true);
  });

  it("does not offer a hidden player to add", () => {
    expect(
      groupControlsMemberVisible(createPlayer({ hide_in_ui: true }), false),
    ).toBe(false);
  });

  it("shows a hidden member, so it can be removed", () => {
    const player = createPlayer({ hide_in_ui: true, private: true });

    expect(groupControlsMemberVisible(player, true)).toBe(true);
  });

  it("offers the hidden player of this device", () => {
    const player = createPlayer({
      player_id: "local-web-player",
      hide_in_ui: true,
      private: true,
    });
    webPlayer.player_id = player.player_id;

    expect(groupControlsMemberVisible(player, false)).toBe(true);
  });

  it("does not offer an admin a player outside the player filter", () => {
    store.currentUser = createAdminUser(["kitchen"]);

    expect(
      groupControlsMemberVisible(createPlayer({ player_id: "kitchen" }), false),
    ).toBe(true);
    expect(
      groupControlsMemberVisible(createPlayer({ player_id: "bedroom" }), false),
    ).toBe(false);
  });

  it("shows a member outside the player filter, so it can be removed", () => {
    store.currentUser = createAdminUser(["kitchen"]);

    expect(
      groupControlsMemberVisible(createPlayer({ player_id: "bedroom" }), true),
    ).toBe(true);
  });

  it("offers the player of this device when the player filter leaves it out", () => {
    const player = createPlayer({ player_id: "local-web-player" });
    webPlayer.player_id = player.player_id;
    store.currentUser = createAdminUser(["kitchen"]);

    expect(groupControlsMemberVisible(player, false)).toBe(true);
  });
});

describe("canHidePlayer", () => {
  it("leaves hiding a speaker or a light to the user", () => {
    expect(canHidePlayer(createPlayer())).toBe(true);
    expect(canHidePlayer(createPlayer({ type: PlayerType.LIGHT }))).toBe(true);
  });

  it("offers no choice for an audio input, which is always hidden", () => {
    expect(canHidePlayer(createPlayer({ type: PlayerType.SOURCE }))).toBe(
      false,
    );
  });

  it("offers no choice for a player the server does not know", () => {
    expect(canHidePlayer(undefined)).toBe(false);
  });
});

describe("canBeGroupMember", () => {
  it("offers a regular player", () => {
    expect(canBeGroupMember(createPlayer())).toBe(true);
  });

  it("offers a light, which joins a group without playing audio", () => {
    expect(canBeGroupMember(createPlayer({ type: PlayerType.LIGHT }))).toBe(
      true,
    );
  });

  it("offers a visualizer, which joins a group without playing audio", () => {
    expect(
      canBeGroupMember(createPlayer({ type: PlayerType.VISUALIZER })),
    ).toBe(true);
  });

  it("offers a metadata display, which joins a group without playing audio", () => {
    expect(canBeGroupMember(createPlayer({ type: PlayerType.DISPLAY }))).toBe(
      true,
    );
  });

  it("keeps a capture-only device out of the picker", () => {
    expect(canBeGroupMember(createPlayer({ type: PlayerType.UNKNOWN }))).toBe(
      false,
    );
    expect(canBeGroupMember(createPlayer({ type: PlayerType.SOURCE }))).toBe(
      false,
    );
  });

  it("keeps a player with locked grouping out of the picker", () => {
    expect(canBeGroupMember(createPlayer({ grouping_locked: true }))).toBe(
      false,
    );
  });
});

describe("isSelectablePlayer", () => {
  it("accepts a healthy regular player", () => {
    expect(isSelectablePlayer(createPlayer())).toBe(true);
  });

  it("rejects an audio input, even a fully set up one", () => {
    expect(isSelectablePlayer(createPlayer({ type: PlayerType.SOURCE }))).toBe(
      false,
    );
  });

  it.each([
    PlayerType.LIGHT,
    PlayerType.DISPLAY,
    PlayerType.VISUALIZER,
    PlayerType.CONTROLLER,
  ])("rejects a %s player, even a fully set up one", (type) => {
    expect(isSelectablePlayer(createPlayer({ type }))).toBe(false);
  });

  it.each([PlayerType.PLAYER, PlayerType.MULTI_CHANNEL, PlayerType.GROUP])(
    "accepts a %s player",
    (type) => {
      expect(isSelectablePlayer(createPlayer({ type }))).toBe(true);
    },
  );

  it("rejects a player that still needs setup", () => {
    expect(
      isSelectablePlayer(createPlayer({ available: false, needs_setup: true })),
    ).toBe(false);
  });

  it("rejects a missing player", () => {
    expect(isSelectablePlayer(undefined)).toBe(false);
  });
});

describe("resolvePlayer", () => {
  it("finds a player by its own id", () => {
    const player = createPlayer({ player_id: "kitchen" });
    api.players = { kitchen: player };

    expect(resolvePlayer("kitchen")).toBe(player);
  });

  it("finds a player by an id it was known under before", () => {
    const player = createPlayer({ player_id: "kitchen", legacy_ids: ["old"] });
    api.players = { kitchen: player };

    expect(resolvePlayer("old")).toBe(player);
  });

  it("prefers the player that has the id itself", () => {
    const merged = createPlayer({ player_id: "merged", legacy_ids: ["attic"] });
    const attic = createPlayer({ player_id: "attic" });
    api.players = { merged, attic };

    expect(resolvePlayer("attic")).toBe(attic);
  });

  it("finds nothing for an id no player goes by", () => {
    api.players = { kitchen: createPlayer({ player_id: "kitchen" }) };

    expect(resolvePlayer("attic")).toBeUndefined();
  });
});

describe("getPlayerSetupReason", () => {
  it.each([
    ["pairing_required", "Pairing required"],
    ["password_required", "Password required"],
    // the same words as any other player that is not available
    ["provider_not_installed", "This player is not (yet) available"],
  ])("names the reason %s", (reason, text) => {
    expect(getPlayerSetupReason(createPlayer({ setup_reason: reason }))).toBe(
      text,
    );
  });

  it("names nothing for a reason it does not know, or none", () => {
    expect(
      getPlayerSetupReason(createPlayer({ setup_reason: "something_new" })),
    ).toBeUndefined();
    expect(getPlayerSetupReason(createPlayer())).toBeUndefined();
    expect(getPlayerSetupReason(undefined)).toBeUndefined();
  });
});

describe("player group controls", () => {
  it("allows editing when compatible players are available", () => {
    const player = createPlayer({
      supported_features: [PlayerFeature.SET_MEMBERS],
      can_group_with: ["office"],
    });

    expect(canEditPlayerGroup(player)).toBe(true);
  });

  it("allows removing dynamic members from an existing group", () => {
    const player = createPlayer({
      supported_features: [PlayerFeature.SET_MEMBERS],
      group_members: ["player", "office"],
    });

    expect(canEditPlayerGroup(player)).toBe(true);
  });

  it("does not allow editing a fully static group", () => {
    const player = createPlayer({
      supported_features: [PlayerFeature.SET_MEMBERS],
      group_members: ["player", "office"],
      static_group_members: ["office"],
    });

    expect(canEditPlayerGroup(player)).toBe(false);
  });

  it("counts the leader and unique children for regular players", () => {
    const player = createPlayer({
      group_members: ["player", "office", "office", "kitchen"],
    });

    expect(getPlayerGroupMemberCount(player)).toBe(3);
  });

  it("counts only children for dedicated group players", () => {
    const player = createPlayer({
      type: PlayerType.GROUP,
      group_members: ["office", "kitchen"],
    });

    expect(getPlayerGroupMemberCount(player)).toBe(2);
  });

  it("recognizes manual and dedicated groups", () => {
    expect(
      isPlayerGrouped(createPlayer({ group_members: ["player", "office"] })),
    ).toBe(true);
    expect(
      isPlayerGrouped(
        createPlayer({
          type: PlayerType.GROUP,
          group_members: ["office"],
        }),
      ),
    ).toBe(true);
    expect(isPlayerGrouped(createPlayer({ group_members: ["player"] }))).toBe(
      false,
    );
  });
});

describe("getAppProtocolName", () => {
  const ownQueue: PlayerSource = {
    id: "player",
    name: "Music Assistant Queue",
    passive: false,
    is_input: false,
    owner_player_id: null,
    can_play_pause: true,
    can_seek: true,
    can_next_previous: true,
    can_shuffle: true,
    can_repeat: true,
    shuffle_enabled: null,
    repeat_mode: null,
  };

  function createSource(overrides: Partial<PlayerSource>): PlayerSource {
    return { ...ownQueue, id: "app", name: "YouTube Music", ...overrides };
  }

  function createProtocol(
    overrides: Partial<PlayerProtocolInfo>,
  ): PlayerProtocolInfo {
    return {
      protocol_id: "own",
      domain: "sonos",
      provider: "sonos",
      role: ProtocolRole.NATIVE,
      available: true,
      active: false,
      ...overrides,
    };
  }

  const chromecast = createProtocol({
    protocol_id: "cast",
    domain: "chromecast",
    provider: "chromecast",
    role: ProtocolRole.AUDIO,
  });
  const airplay = createProtocol({
    protocol_id: "airplay",
    domain: "airplay",
    provider: "airplay",
    role: ProtocolRole.AUDIO,
  });

  function createAppPlayer(overrides: Partial<Player> = {}): Player {
    return createPlayer({
      active_source: "app",
      source_list: [ownQueue, createSource({ passive: true })],
      protocols: [createProtocol({}), { ...chromecast, active: true }, airplay],
      ...overrides,
    });
  }

  beforeEach(() => {
    api.providerManifests.chromecast = {
      name: "Chromecast",
    } as ProviderManifest;
    api.providerManifests.airplay = { name: "AirPlay" } as ProviderManifest;
  });

  afterEach(() => {
    delete api.providerManifests.chromecast;
    delete api.providerManifests.airplay;
  });

  it("names the protocol an app from outside plays on", () => {
    expect(getAppProtocolName(createAppPlayer())).toBe("Chromecast");
    expect(
      getAppProtocolName(createAppPlayer({ active_output_protocol: "native" })),
    ).toBe("Chromecast");
  });

  it("names nothing while Music Assistant's own output is active", () => {
    expect(
      getAppProtocolName(
        createAppPlayer({
          active_output_protocol: "airplay",
          protocols: [
            createProtocol({}),
            chromecast,
            { ...airplay, active: true },
          ],
        }),
      ),
    ).toBeUndefined();
    // the own protocol is marked active for native playback
    expect(
      getAppProtocolName(
        createAppPlayer({
          active_output_protocol: "native",
          protocols: [createProtocol({ active: true }), chromecast, airplay],
        }),
      ),
    ).toBeUndefined();
  });

  it("names nothing while the player plays its own queue", () => {
    expect(
      getAppProtocolName(createAppPlayer({ active_source: "player" })),
    ).toBeUndefined();
    expect(
      getAppProtocolName(createAppPlayer({ active_source: null })),
    ).toBeUndefined();
  });

  it("names nothing without protocols", () => {
    expect(getAppProtocolName(createAppPlayer({ protocols: [] }))).toBe(
      undefined,
    );
    // a server that marks no protocol active
    expect(
      getAppProtocolName(
        createAppPlayer({
          protocols: [createProtocol({}), chromecast, airplay],
        }),
      ),
    ).toBeUndefined();
  });

  it("names nothing when the source already carries the protocol's name", () => {
    expect(
      getAppProtocolName(
        createAppPlayer({
          source_list: [
            ownQueue,
            createSource({ name: "AirPlay", passive: true }),
          ],
          protocols: [
            createProtocol({}),
            chromecast,
            { ...airplay, active: true },
          ],
        }),
      ),
    ).toBeUndefined();
  });

  it("never names a protocol by its domain", () => {
    delete api.providerManifests.chromecast;
    expect(getAppProtocolName(createAppPlayer())).toBeUndefined();
  });

  it("labels the active source with the protocol its app plays on", () => {
    const player = createAppPlayer();
    expect(getSourceLabel(player, player.source_list[1])).toBe(
      "YouTube Music • Chromecast",
    );
    expect(getSourceLabel(player, ownQueue)).toBe("Music Assistant Queue");
    expect(
      getSourceLabel(createAppPlayer({ protocols: [] }), player.source_list[1]),
    ).toBe("YouTube Music");
  });
});
