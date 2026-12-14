import type { ContextMenuItem } from "@/helpers/context_menu_item";
import api from "@/plugins/api";
import {
  getPlayerMenuItems,
  getPlayerSetupMenuItem,
} from "@/helpers/player_menu_items";
import {
  PlaybackState,
  PLAYER_CONTROL_NONE,
  PlayerFeature,
  PlayerType,
  ProtocolRole,
  type AIRadioHost,
  type AIRadioQueueDJStatus,
  type Player,
  type PlayerOption,
  type PlayerQueue,
  type PlayerSource,
  RepeatMode,
  Scope,
} from "@/plugins/api/interfaces";
import { getLucideIcon } from "@/helpers/icon";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playerQueue } from "../fixtures/playerQueue";
import { playerSource } from "../fixtures/playerSource";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";

const {
  aiRadioAvailableRef,
  announcementAvailableRef,
  emitEvent,
  hasScope,
  hostsRef,
  openAnnouncementDialog,
  queueDjStatusRef,
  togglePlayerPower,
  routerPush,
  setQueueDj,
  storeMock,
} = vi.hoisted(() => ({
  aiRadioAvailableRef: { value: false },
  announcementAvailableRef: { value: false },
  emitEvent: vi.fn(),
  hasScope: vi.fn<(scope: Scope) => boolean>(),
  hostsRef: { value: [] as AIRadioHost[] },
  openAnnouncementDialog: vi.fn(),
  queueDjStatusRef: { value: {} as AIRadioQueueDJStatus },
  togglePlayerPower: vi.fn(),
  routerPush: vi.fn(),
  setQueueDj: vi.fn(),
  storeMock: {
    enabledPlugins: new Set(["milkdrop_visualizer"]),
    showFullscreenPlayer: true,
    showPlayersMenu: true,
  },
}));

vi.mock("@/plugins/api", () => {
  const api = {
    players: {},
    providerManifests: { chromecast: { name: "Chromecast" } },
    playerCommandShuffle: vi.fn(),
    playerCommandRepeat: vi.fn(),
    queueCommandTransfer: vi.fn(),
  };
  return { api, default: api };
});

const { webPlayerMock } = vi.hoisted(() => ({
  webPlayerMock: {
    player_id: "this_browser",
    tabMode: "sendspin",
    unlockAudio: vi.fn(() => Promise.resolve(true)),
  },
}));

vi.mock("@/plugins/web_player", () => ({
  webPlayer: webPlayerMock,
  isPlaybackMode: (mode: string) => mode === "sendspin",
}));

vi.mock("@/plugins/auth", () => ({
  authManager: {
    hasScope,
  },
}));

vi.mock("@/plugins/router", () => ({
  default: {
    push: routerPush,
  },
}));

vi.mock("@/plugins/eventbus", () => ({
  eventbus: {
    emit: emitEvent,
  },
}));

vi.mock("@/plugins/store", () => ({
  store: storeMock,
}));

vi.mock("@/helpers/player_group_playback", () => ({
  togglePlayerPower,
}));

vi.mock("@/helpers/sleep_timer", () => ({
  getSleepTimerMenuItem: () => ({ label: "sleep_timer" }),
  sleepTimerActive: () => false,
}));

vi.mock("@/composables/useAnnouncement", () => ({
  useAnnouncement: () => ({
    announcementAvailable: announcementAvailableRef,
    openAnnouncementDialog,
  }),
}));

vi.mock("@/composables/useAudioOverlay", () => ({
  useAudioOverlay: () => ({
    openOverlayDialog: vi.fn(),
    overlayAvailable: { value: false },
  }),
}));

vi.mock("@/composables/ai-radio/useHosts", () => ({
  useHosts: () => ({
    hosts: hostsRef,
    queueDjStatus: queueDjStatusRef,
    aiRadioAvailable: aiRadioAvailableRef,
    setQueueDj,
  }),
}));

vi.mock("vue-sonner", () => ({
  toast: {
    error: vi.fn(),
  },
}));

// a member unless a test says otherwise
beforeEach(() => {
  hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));
});

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    player_id: "kitchen",
    type: PlayerType.PLAYER,
    power_control: PLAYER_CONTROL_NONE,
    supported_features: [],
    source_list: [],
    sound_mode_list: [],
    options: [],
    needs_setup: false,
    ...overrides,
  } as Player;
}

/** Every entry of the menu, its submenus' entries included, in menu order. */
function allEntries(menuItems: ContextMenuItem[]): ContextMenuItem[] {
  return menuItems.flatMap((item) => [
    item,
    ...allEntries(item.subItems ?? []),
  ]);
}

const menuEntries = (...args: Parameters<typeof getPlayerMenuItems>) =>
  allEntries(getPlayerMenuItems(...args));

function makeQueue(overrides: Partial<PlayerQueue> = {}): PlayerQueue {
  return playerQueue({ queue_id: "kitchen", ...overrides });
}

function openSettingsItem(
  menuItems: ContextMenuItem[],
): ContextMenuItem | undefined {
  return menuItems.find((item) => item.label === "open_settings");
}

function makeHost(overrides: Partial<AIRadioHost> = {}): AIRadioHost {
  return {
    id: "host-1",
    name: "Robo DJ",
    instructions: "",
    tts_engine: "",
    language: "",
    options: {},
    section_ids: [],
    section_order: [],
    merge_section_id: "",
    ...overrides,
  };
}

/** A queue's DJ entry: manually armed with no station, or auto-armed by the show it plays. */
function djEntry(hostId: string, stationId = ""): AIRadioQueueDJStatus[string] {
  return { host_id: hostId, station_id: stationId };
}

describe("getPlayerSetupMenuItem", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storeMock.showFullscreenPlayer = true;
    storeMock.showPlayersMenu = true;
  });

  it("omits players without a setup flow", () => {
    expect(
      getPlayerSetupMenuItem({
        player_id: "kitchen",
        needs_setup: false,
        has_setup_flow: false,
      }),
    ).toBeUndefined();
  });

  it("offers to reconfigure a configured player", () => {
    const item = getPlayerSetupMenuItem({
      player_id: "kitchen",
      needs_setup: false,
      has_setup_flow: true,
    });

    expect(item?.label).toBe("reconfigure_player");
  });

  it("offers to configure and starts the flow for a setup-required player", () => {
    const item = getPlayerSetupMenuItem({
      player_id: "kitchen",
      needs_setup: true,
      has_setup_flow: false,
    });

    expect(item?.label).toBe("configure_player");
    item?.action?.();
    expect(storeMock.showFullscreenPlayer).toBe(false);
    expect(storeMock.showPlayersMenu).toBe(false);
    expect(emitEvent).toHaveBeenCalledWith("setupFlowDialog", {
      kind: "player",
      playerId: "kitchen",
    });
  });
});

describe("getPlayerMenuItems power", () => {
  it("routes power changes through the group playback guard", () => {
    const player = makePlayer({
      power_control: "power",
      powered: true,
    });
    const powerItem = menuEntries(player, undefined, {
      context: "queue",
    }).find((item) => item.label === "power_off_player");

    powerItem?.action?.();

    expect(togglePlayerPower).toHaveBeenCalledWith(player);
  });

  it("leaves power to the player card's own button", () => {
    const player = makePlayer({ power_control: "power", powered: true });
    const labels = menuEntries(player, undefined, {
      context: "player",
    }).map((item) => item.label);

    expect(labels).not.toContain("power_off_player");
  });
});

describe("getPlayerMenuItems sound mode", () => {
  it.each(["queue", "player"] as const)(
    "lists sound modes in the %s menu",
    (context) => {
      const player = makePlayer({
        sound_mode_list: [
          { id: "movie", name: "Movie", passive: false },
          { id: "music", name: "Music", passive: false },
        ],
        active_sound_mode: "music",
      });
      const labels = menuEntries(player, undefined, { context }).map(
        (item) => item.label,
      );

      expect(labels).toContain("select_sound_mode");
    },
  );
});

describe("getPlayerMenuItems structure", () => {
  // a player and queue that every entry applies to
  const fullPlayer = () =>
    makePlayer({
      power_control: "power",
      powered: true,
      playback_state: PlaybackState.PLAYING,
      source_list: [
        playerSource({ id: "kitchen", name: "Kitchen", passive: false }),
        playerSource({ id: "line_in", name: "Line-in", passive: false }),
      ],
      active_source: "kitchen",
      sound_mode_list: [
        { id: "movie", name: "Movie", passive: false },
        { id: "music", name: "Music", passive: false },
      ],
      active_sound_mode: "music",
    });

  beforeEach(() => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
    aiRadioAvailableRef.value = true;
    announcementAvailableRef.value = true;
    hostsRef.value = [makeHost()];
  });

  it("groups the fullscreen menu", () => {
    const menuItems = getPlayerMenuItems(
      fullPlayer(),
      makeQueue({ active: true, items: 3 }),
      {
        context: "queue",
        playbackItems: [{ label: "change_playback_speed" }],
        displayItems: [{ label: "settings.show_waveform.label" }],
        extraItems: [{ label: "share.open_preview" }],
      },
    );
    const subLabels = (label: string) =>
      menuItems
        .find((item) => item.label === label)
        ?.subItems?.map((item) => item.label);

    expect(menuItems.map((item) => item.label)).toEqual([
      "power_off_player",
      "play_announcement",
      "share.open_preview",
      "player_menu.playback",
      "queue",
      "sleep_timer",
      "select_source",
      "select_sound_mode",
      "player_menu.display",
      "open_settings",
    ]);
    expect(subLabels("player_menu.playback")).toEqual([
      "stop_playback",
      "shuffle_enable",
      "select_repeat_mode",
      "change_playback_speed",
    ]);
    expect(subLabels("queue")).toEqual([
      "transfer_queue",
      "queue_clear",
      "add_queue_to_playlist",
      "ai_dj",
    ]);
    expect(subLabels("player_menu.display")).toEqual([
      "settings.show_waveform.label",
      "settings.visualizer_enabled.label",
    ]);
  });

  it("keeps the player menu to the player's own entries", () => {
    const menuItems = getPlayerMenuItems(
      fullPlayer(),
      makeQueue({ active: true, items: 3 }),
      { context: "player" },
    );

    expect(menuItems.map((item) => item.label)).toEqual([
      "play_announcement",
      "transfer_queue",
      "select_source",
      "select_sound_mode",
      "open_settings",
    ]);
  });

  it("leaves out a group with no entries", () => {
    const menuItems = getPlayerMenuItems(makePlayer(), undefined, {
      context: "queue",
    });
    const labels = menuItems.map((item) => item.label);

    expect(labels).not.toContain("player_menu.playback");
    expect(labels).not.toContain("queue");
  });
});

describe("getPlayerMenuItems settings shortcuts", () => {
  // the settings sections are reached from the settings page itself now, so these
  // menus only offer the way in
  const MOVED_TO_SETTINGS_PAGE = [
    "open_player_settings",
    "open_queue_settings",
    "open_dsp_settings",
    "player_options.open",
    "reconfigure_player",
    "configure_player",
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
    storeMock.showFullscreenPlayer = true;
    storeMock.showPlayersMenu = true;
  });

  it.each(["player", "queue"] as const)(
    "offers one way into the settings from the %s menu",
    (context) => {
      // a player that used to grow a shortcut for every one of these
      const menuItems = menuEntries(
        makePlayer({
          has_setup_flow: true,
          options: [{ key: "eq", name: "EQ" } as PlayerOption],
        }),
        makeQueue(),
        { context },
      );
      const labels = menuItems.map((item) => item.label);

      expect(labels.filter((label) => label === "open_settings")).toEqual([
        "open_settings",
      ]);
      for (const moved of MOVED_TO_SETTINGS_PAGE) {
        expect(labels).not.toContain(moved);
      }
    },
  );

  it("opens the player settings page from the player menu", () => {
    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "player",
    });
    const settingsItem = openSettingsItem(menuItems);

    expect(settingsItem?.subItems).toBeUndefined();
    settingsItem?.action?.();

    expect(routerPush).toHaveBeenCalledWith("/settings/editplayer/kitchen");
    expect(storeMock.showFullscreenPlayer).toBe(false);
    expect(storeMock.showPlayersMenu).toBe(false);
  });

  it("picks a settings page from the fullscreen player", () => {
    const menuItems = menuEntries(
      makePlayer({ options: [{ key: "eq", name: "EQ" } as PlayerOption] }),
      makeQueue(),
      { context: "queue" },
    );
    const subItems = openSettingsItem(menuItems)?.subItems ?? [];

    expect(subItems.map((item) => item.label)).toEqual([
      "settings.queue_settings",
      "settings.player_settings",
      "settings.category.dsp",
      "settings.category.options",
    ]);
    for (const subItem of subItems) subItem.action?.();

    expect(routerPush.mock.calls.flat()).toEqual([
      "/settings/editqueue/kitchen",
      "/settings/editplayer/kitchen",
      "/settings/editplayer/kitchen/dsp",
      "/settings/editplayer/kitchen/options",
    ]);
    expect(storeMock.showFullscreenPlayer).toBe(false);
    expect(storeMock.showPlayersMenu).toBe(false);
  });

  it("leaves out the DSP settings for a group player", () => {
    const menuItems = menuEntries(
      makePlayer({ type: PlayerType.GROUP }),
      makeQueue(),
      { context: "queue" },
    );

    expect(
      openSettingsItem(menuItems)?.subItems?.map((item) => item.label),
    ).toEqual(["settings.queue_settings", "settings.player_settings"]);
  });

  it.each([PlayerType.VISUALIZER, PlayerType.LIGHT])(
    "leaves out the DSP settings for a %s player, which plays no audio",
    (type) => {
      const menuItems = getPlayerMenuItems(makePlayer({ type }), undefined, {
        context: "queue",
      });

      expect(
        openSettingsItem(menuItems)?.subItems?.map((item) => item.label),
      ).toEqual(["settings.player_settings"]);
    },
  );

  it("leaves out the queue settings while playing from another source", () => {
    const menuItems = menuEntries(makePlayer(), undefined, {
      context: "queue",
    });

    expect(
      openSettingsItem(menuItems)?.subItems?.map((item) => item.label),
    ).toEqual(["settings.player_settings", "settings.category.dsp"]);
  });

  it("keeps the settings out of a member's menu", () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "player",
    });

    expect(menuItems.map((item) => item.label)).not.toContain("open_settings");
  });

  it("offers the settings to any role that may change player settings", () => {
    hasScope.mockImplementation(
      scopeChecker([...BUILTIN_ROLE_SCOPES.guest, Scope.CONFIG_PLAYERS_WRITE]),
    );

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "player",
    });

    expect(openSettingsItem(menuItems)).toBeDefined();
  });
});

describe("getPlayerMenuItems add queue to playlist", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const labels = () =>
    menuEntries(makePlayer(), makeQueue({ items: 3 }), {
      context: "queue",
    }).map((item) => item.label);

  it("offers adding the queue to a member", () => {
    expect(labels()).toContain("add_queue_to_playlist");
  });

  it("keeps adding the queue from a role that may not change the library", () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.guest));

    expect(labels()).not.toContain("add_queue_to_playlist");
  });
});

describe("getPlayerMenuItems play announcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    announcementAvailableRef.value = false;
  });

  it("omits the entry when no tts engine is set up", () => {
    const menuItems = menuEntries(makePlayer(), undefined, {
      context: "player",
    });

    expect(menuItems.map((item) => item.label)).not.toContain(
      "play_announcement",
    );
  });

  it("omits the entry for a protocol player", () => {
    announcementAvailableRef.value = true;

    const menuItems = menuEntries(
      makePlayer({ type: PlayerType.PROTOCOL }),
      undefined,
      { context: "player" },
    );

    expect(menuItems.map((item) => item.label)).not.toContain(
      "play_announcement",
    );
  });

  it("offers the entry for a player without native announcement support", () => {
    // the server falls back to its own implementation, so this is not gated on
    // PlayerFeature.PLAY_ANNOUNCEMENT
    announcementAvailableRef.value = true;

    const menuItems = menuEntries(
      makePlayer({ supported_features: [] }),
      undefined,
      { context: "player" },
    );

    expect(menuItems.map((item) => item.label)).toContain("play_announcement");
  });

  it("opens the announcement dialog for the player from both menus", () => {
    announcementAvailableRef.value = true;
    const player = makePlayer();

    for (const context of ["player", "queue"] as const) {
      const menuItems = menuEntries(player, makeQueue(), { context });
      const announcement = menuItems.find(
        (item) => item.label === "play_announcement",
      );

      expect(announcement).toBeDefined();
      announcement!.action!();
      expect(openAnnouncementDialog).toHaveBeenCalledWith("kitchen");
    }
  });
});

describe("getPlayerMenuItems ai dj", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    aiRadioAvailableRef.value = false;
    hostsRef.value = [];
    queueDjStatusRef.value = {};
  });

  it("omits the ai_dj entry without an available ai_radio provider", () => {
    hostsRef.value = [makeHost()];

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });

    expect(menuItems.map((item) => item.label)).not.toContain("ai_dj");
  });

  it("omits the ai_dj entry for a role that may not load the hosts", () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.guest));
    aiRadioAvailableRef.value = true;
    hostsRef.value = [makeHost()];

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });

    expect(menuItems.map((item) => item.label)).not.toContain("ai_dj");
  });

  it("lists one entry per host plus an off entry when ai_radio is available", () => {
    aiRadioAvailableRef.value = true;
    hostsRef.value = [
      makeHost({ id: "host-1", name: "Robo DJ" }),
      makeHost({ id: "host-2", name: "Chill Casey" }),
    ];
    queueDjStatusRef.value = { kitchen: djEntry("host-1") };

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });
    const aiDj = menuItems.find((item) => item.label === "ai_dj");

    expect(aiDj?.subItems?.map((item) => item.label)).toEqual([
      "Robo DJ",
      "Chill Casey",
      "ai_dj_off",
    ]);
    expect(
      aiDj?.subItems?.find((item) => item.label === "Robo DJ")?.selected,
    ).toBe(true);
    expect(
      aiDj?.subItems?.find((item) => item.label === "Chill Casey")?.selected,
    ).toBe(false);
    expect(
      aiDj?.subItems?.find((item) => item.label === "ai_dj_off")?.selected,
    ).toBe(false);
  });

  it("checks the off entry when the queue has no dj host assigned", () => {
    aiRadioAvailableRef.value = true;
    hostsRef.value = [makeHost()];
    queueDjStatusRef.value = {};

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });
    const aiDj = menuItems.find((item) => item.label === "ai_dj");

    expect(
      aiDj?.subItems?.find((item) => item.label === "ai_dj_off")?.selected,
    ).toBe(true);
  });

  it("shows a single disabled row naming the show's host while a show is on air on this queue", () => {
    aiRadioAvailableRef.value = true;
    hostsRef.value = [makeHost({ id: "host-1", name: "Robo DJ" })];
    queueDjStatusRef.value = { kitchen: djEntry("host-1", "show-1") };

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });
    const aiDj = menuItems.find((item) => item.label === "ai_dj_show_on_air");

    expect(aiDj).toBeDefined();
    expect(aiDj?.disabled).toBe(true);
    expect(aiDj?.subItems).toBeUndefined();
    expect(aiDj?.labelArgs).toEqual(["Robo DJ"]);
    expect(menuItems.map((item) => item.label)).not.toContain("ai_dj");
  });

  it("renders the normal hosts submenu when the running show is on a different queue", () => {
    aiRadioAvailableRef.value = true;
    hostsRef.value = [makeHost({ id: "host-1", name: "Robo DJ" })];
    queueDjStatusRef.value = { "other-queue": djEntry("host-1", "show-1") };

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });
    const aiDj = menuItems.find((item) => item.label === "ai_dj");

    expect(aiDj).toBeDefined();
    expect(aiDj?.subItems?.map((item) => item.label)).toEqual([
      "Robo DJ",
      "ai_dj_off",
    ]);
    expect(menuItems.map((item) => item.label)).not.toContain(
      "ai_dj_show_on_air",
    );
  });

  it("falls back to a nameless label when the on-air show's host can't be resolved", () => {
    aiRadioAvailableRef.value = true;
    hostsRef.value = [];
    queueDjStatusRef.value = { kitchen: djEntry("deleted-host", "show-1") };

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });
    const aiDj = menuItems.find(
      (item) => item.label === "ai_dj_show_on_air_unknown",
    );

    expect(aiDj).toBeDefined();
    expect(aiDj?.disabled).toBe(true);
    expect(aiDj?.subItems).toBeUndefined();
    expect(aiDj?.labelArgs).toEqual([]);
    expect(menuItems.map((item) => item.label)).not.toContain("ai_dj");
  });

  it("assigns the clicked host as the queue's dj", () => {
    aiRadioAvailableRef.value = true;
    hostsRef.value = [makeHost({ id: "host-1", name: "Robo DJ" })];

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });
    menuItems
      .find((item) => item.label === "ai_dj")
      ?.subItems?.find((item) => item.label === "Robo DJ")
      ?.action?.();

    expect(setQueueDj).toHaveBeenCalledWith("kitchen", "host-1");
  });

  it("clears the queue's dj via the off entry", () => {
    aiRadioAvailableRef.value = true;
    hostsRef.value = [makeHost({ id: "host-1" })];
    queueDjStatusRef.value = { kitchen: djEntry("host-1") };

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });
    menuItems
      .find((item) => item.label === "ai_dj")
      ?.subItems?.find((item) => item.label === "ai_dj_off")
      ?.action?.();

    expect(setQueueDj).toHaveBeenCalledWith("kitchen", null);
  });

  it("reports a failed dj assignment instead of dropping the rejection", async () => {
    const { toast } = await import("vue-sonner");
    aiRadioAvailableRef.value = true;
    hostsRef.value = [makeHost({ id: "host-1", name: "Robo DJ" })];
    setQueueDj.mockRejectedValueOnce(new Error("Connection lost"));

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "queue",
    });
    await menuItems
      .find((item) => item.label === "ai_dj")
      ?.subItems?.find((item) => item.label === "Robo DJ")
      ?.action?.();

    expect(toast.error).toHaveBeenCalledWith("Connection lost");
  });

  it("omits the ai_dj entry outside the queue menu context", () => {
    aiRadioAvailableRef.value = true;
    hostsRef.value = [makeHost()];

    const menuItems = menuEntries(makePlayer(), makeQueue(), {
      context: "player",
    });

    expect(menuItems.map((item) => item.label)).not.toContain("ai_dj");
  });
});

describe("getPlayerMenuItems select source", () => {
  afterEach(() => {
    api.players = {};
  });

  it("names the protocol an app from outside plays on", () => {
    const player = makePlayer({
      source_list: [
        playerSource({ id: "kitchen", name: "Queue", passive: false }),
        playerSource({ id: "youtube", name: "YouTube" }),
      ],
      active_source: "youtube",
      active_output_protocol: null,
      protocols: [
        {
          protocol_id: "cast-1",
          domain: "chromecast",
          provider: "chromecast",
          role: ProtocolRole.AUDIO,
          available: true,
          active: true,
        },
      ],
    });

    expect(sourceEntries(player).map((item) => item.text)).toEqual([
      "Queue",
      "YouTube • Chromecast",
    ]);
  });

  it("names the player a source belongs to below its name", () => {
    api.players = {
      den: makePlayer({ player_id: "den", name: "Den" }),
    } as unknown as typeof api.players;
    const player = makePlayer({
      source_list: [
        playerSource({ id: "kitchen", name: "Queue", passive: false }),
        playerSource({
          id: "den-line-in",
          name: "Line In",
          passive: false,
          owner_player_id: "den",
        }),
      ],
    });

    expect(
      sourceEntries(player).map(({ text, subtitle }) => ({ text, subtitle })),
    ).toEqual([
      { text: "Line In", subtitle: "Den" },
      { text: "Queue", subtitle: undefined },
    ]);
  });

  it("tells apart sources that share a name, sorted by their player", () => {
    api.players = {
      den: makePlayer({ player_id: "den", name: "Den" }),
      attic: makePlayer({ player_id: "attic", name: "Attic" }),
    } as unknown as typeof api.players;
    const lineIn = (owner: string) =>
      playerSource({
        id: `${owner}-line-in`,
        name: "Line In",
        passive: false,
        owner_player_id: owner,
      });
    const player = makePlayer({
      source_list: [
        playerSource({ id: "kitchen", name: "Queue", passive: false }),
        lineIn("den"),
        lineIn("attic"),
      ],
    });

    const entries = sourceEntries(player);
    expect(entries.map(({ text, subtitle }) => [text, subtitle])).toEqual([
      ["Line In", "Attic"],
      ["Line In", "Den"],
      ["Queue", undefined],
    ]);
    // the menu renders an entry per label, so each must be unique
    expect(new Set(entries.map((item) => item.label)).size).toBe(3);
  });

  function sourceEntries(player: Player): ContextMenuItem[] {
    return (
      getPlayerMenuItems(player, undefined, { context: "player" }).find(
        (item) => item.label === "select_source",
      )?.subItems ?? []
    );
  }
});

describe("visualizer menu entry", () => {
  const VISUALIZER_LABEL = "settings.visualizer_enabled.label";

  it("is offered whatever the player plays over", () => {
    const player = makePlayer();
    api.players = { kitchen: player } as unknown as typeof api.players;

    const menuItems = menuEntries(player, undefined, {
      context: "queue",
    });

    expect(menuItems.map((item) => item.label)).toContain(VISUALIZER_LABEL);
  });

  it("is a popout with all settings, targeting this player", () => {
    const player = makePlayer();
    api.players = { kitchen: player } as unknown as typeof api.players;

    const menuItems = menuEntries(player, undefined, {
      context: "queue",
    });

    const entry = menuItems.find((item) => item.label === VISUALIZER_LABEL);
    expect(entry?.subComponent).toBeTruthy();
    expect(entry?.componentProps).toEqual({ playerId: player.player_id });
    // no toggle leaf: the on/off switch lives inside the popout
    expect(entry?.action).toBeUndefined();
  });
});

describe("shuffle and repeat", () => {
  const SPOTIFY = "spotify://audio_source/main";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  /** A player taken over by a live external source, as the server publishes it. */
  function playerOnSource(source: Partial<PlayerSource> = {}): Player {
    const live = playerSource({
      id: SPOTIFY,
      name: "Spotify Connect",
      ...source,
    });
    return makePlayer({ active_source: SPOTIFY, source_list: [live] });
  }

  function labels(player: Player, queue?: PlayerQueue): string[] {
    return menuEntries(player, queue, { context: "queue" }).map(
      (item) => item.label,
    );
  }

  function entry(
    player: Player,
    label: string,
    queue?: PlayerQueue,
  ): ContextMenuItem | undefined {
    return menuEntries(player, queue, { context: "queue" }).find(
      (item) => item.label === label,
    );
  }

  // the queue is a source like any other, listed under the player's own id, so
  // the command names it and the server refuses it once something else has
  // taken the player
  it("shuffles the queue through the player when one is playing", () => {
    entry(makePlayer(), "shuffle_enable", makeQueue())?.action?.();

    expect(api.playerCommandShuffle).toHaveBeenCalledWith(
      "kitchen",
      true,
      "kitchen",
    );
  });

  it("shuffles a live source's own session through the player", () => {
    const player = playerOnSource({ can_shuffle: true });

    entry(player, "shuffle_enable")?.action?.();

    expect(api.playerCommandShuffle).toHaveBeenCalledWith(
      "kitchen",
      true,
      SPOTIFY,
    );
  });

  it("reads the shuffle state the source reports", () => {
    const player = playerOnSource({ can_shuffle: true, shuffle_enabled: true });

    entry(player, "shuffle_disable")?.action?.();

    expect(api.playerCommandShuffle).toHaveBeenCalledWith(
      "kitchen",
      false,
      SPOTIFY,
    );
  });

  // the menu can sit open while a websocket update lands; updates Object.assign
  // onto the player, so the click must act on what is true then, not at build
  it("shuffles against the state at click time, not at build time", () => {
    const player = playerOnSource({
      can_shuffle: true,
      shuffle_enabled: false,
    });
    const item = entry(player, "shuffle_enable");

    // the source list arrives as a fresh array on a player update
    player.source_list = [
      playerSource({
        id: SPOTIFY,
        name: "Spotify Connect",
        can_shuffle: true,
        shuffle_enabled: true,
      }),
    ];
    item?.action?.();

    expect(api.playerCommandShuffle).toHaveBeenCalledWith(
      "kitchen",
      false,
      SPOTIFY,
    );
  });

  it("shuffles the queue against the state at click time", () => {
    const queue = makeQueue({ shuffle_enabled: false });
    const item = entry(makePlayer(), "shuffle_enable", queue);

    queue.shuffle_enabled = true;
    item?.action?.();

    expect(api.playerCommandShuffle).toHaveBeenCalledWith(
      "kitchen",
      false,
      "kitchen",
    );
  });

  // the source can end while the menu sits open, and the player's own queue
  // takes it back — a command meant for the session must not land there
  it("still names the shuffle source that ended while the menu was open", () => {
    const player = playerOnSource({ can_shuffle: true, shuffle_enabled: true });
    const item = entry(player, "shuffle_disable");

    // MA's queue is back, so the player reports itself as its own source
    player.active_source = "kitchen";
    player.source_list = [playerSource({ id: "kitchen", name: "Queue" })];
    item?.action?.();

    // whatever value it carries is moot: the command is addressed to the
    // session that ended, so the server refuses it rather than shuffle the
    // queue that took the player back
    expect(api.playerCommandShuffle).toHaveBeenCalledWith(
      "kitchen",
      expect.any(Boolean),
      SPOTIFY,
    );
  });

  // the other way around, and the reason the queue names its target too: a
  // source takes the player while the menu sits open, and the setting would
  // otherwise land on a queue that is no longer playing and surprise the user
  // whenever it resumes
  it("still names the queue a source took over while the menu was open", () => {
    const player = makePlayer();
    const item = entry(player, "shuffle_enable", makeQueue());

    player.active_source = SPOTIFY;
    player.source_list = [
      playerSource({ id: SPOTIFY, name: "Spotify Connect", can_shuffle: true }),
    ];
    item?.action?.();

    expect(api.playerCommandShuffle).toHaveBeenCalledWith(
      "kitchen",
      true,
      "kitchen",
    );
  });

  it("repeats within a live source's own session through the player", () => {
    const player = playerOnSource({ can_repeat: true });

    entry(player, "select_repeat_mode")?.subItems?.[1]?.action?.();

    expect(api.playerCommandRepeat).toHaveBeenCalledWith(
      "kitchen",
      RepeatMode.ALL,
      SPOTIFY,
    );
  });

  it("repeats the queue through the player when one is playing", () => {
    entry(
      makePlayer(),
      "select_repeat_mode",
      makeQueue(),
    )?.subItems?.[1]?.action?.();

    expect(api.playerCommandRepeat).toHaveBeenCalledWith(
      "kitchen",
      RepeatMode.ALL,
      "kitchen",
    );
  });

  it("still names the repeat source that ended while the menu was open", () => {
    const player = playerOnSource({ can_repeat: true });
    const item = entry(player, "select_repeat_mode");

    player.active_source = "kitchen";
    player.source_list = [playerSource({ id: "kitchen", name: "Queue" })];
    item?.subItems?.[1]?.action?.();

    expect(api.playerCommandRepeat).toHaveBeenCalledWith(
      "kitchen",
      RepeatMode.ALL,
      SPOTIFY,
    );
  });

  it("marks the repeat mode the source reports", () => {
    const player = playerOnSource({
      can_repeat: true,
      repeat_mode: RepeatMode.ONE,
    });

    const subItems = entry(player, "select_repeat_mode")?.subItems;

    expect(subItems?.map((item) => item.selected)).toEqual([
      false,
      false,
      true,
    ]);
  });

  // a source that cannot be reordered would accept the command and do nothing,
  // so it must not be offered at all
  it("offers neither for a source that cannot be reordered", () => {
    const shown = labels(playerOnSource());

    expect(shown).not.toContain("shuffle_enable");
    expect(shown).not.toContain("select_repeat_mode");
  });

  it("offers neither with nothing playing", () => {
    const shown = labels(makePlayer());

    expect(shown).not.toContain("shuffle_enable");
    expect(shown).not.toContain("select_repeat_mode");
  });

  // the MA queue sits in the source list under the player's own id
  it("never mistakes the player's own queue for a source", () => {
    const own = playerSource({
      id: "kitchen",
      can_shuffle: true,
      can_repeat: true,
    });
    const player = makePlayer({
      active_source: "kitchen",
      source_list: [own],
    });

    expect(labels(player)).not.toContain("shuffle_enable");
  });

  it("offers neither on a dynamic queue", () => {
    const shown = labels(makePlayer(), makeQueue({ is_dynamic: true }));

    expect(shown).not.toContain("shuffle_enable");
    expect(shown).not.toContain("select_repeat_mode");
  });
});

describe("transfer queue", () => {
  function transferItems(players: Player[]): ContextMenuItem[] {
    api.players = Object.fromEntries(
      players.map((p) => [p.player_id, p]),
    ) as unknown as typeof api.players;
    const menuItems = menuEntries(
      makePlayer(),
      makeQueue({ active: true, items: 3 }),
      { context: "queue" },
    );
    return (
      menuItems.find((item) => item.label === "transfer_queue")?.subItems ?? []
    );
  }

  async function targetOf(item: ContextMenuItem): Promise<string> {
    await Promise.resolve(item.action?.());
    return vi.mocked(api.queueCommandTransfer).mock.lastCall![1];
  }

  async function targetsOf(items: ContextMenuItem[]): Promise<string[]> {
    const ids: string[] = [];
    for (const item of items) ids.push(await targetOf(item));
    return ids;
  }

  function target(overrides: Partial<Player>): Player {
    return makePlayer({
      enabled: true,
      available: true,
      output_protocols: [],
      group_members: [],
      ...overrides,
    });
  }

  it("offers this device first even though it is hidden", async () => {
    const items = transferItems([
      target({ player_id: "kitchen" }),
      target({ player_id: "attic", name: "Attic" }),
      target({ player_id: "this_browser", hide_in_ui: true, private: true }),
      target({ player_id: "garage", name: "Garage", hide_in_ui: true }),
    ]);

    expect(await targetsOf(items)).toEqual(["this_browser", "attic"]);
    expect(items.map((item) => item.separatorAfter)).toEqual([true, false]);
  });

  it("shows the icon the user picked for this device", async () => {
    const [device] = transferItems([
      target({
        player_id: "this_browser",
        hide_in_ui: true,
        private: true,
        icon: "headphones",
      }),
    ]);

    expect(device.icon).toBe(getLucideIcon("headphones"));
  });

  it("leaves out the separator when this device is the only target", async () => {
    const items = transferItems([
      target({ player_id: "this_browser", hide_in_ui: true, private: true }),
    ]);

    expect(items[0].separatorAfter).toBe(false);
  });

  it("offers this device while it plays in the source group", async () => {
    const items = transferItems([
      target({
        player_id: "this_browser",
        hide_in_ui: true,
        private: true,
        synced_to: "kitchen",
      }),
      target({ player_id: "attic", synced_to: "kitchen" }),
    ]);

    expect(await targetsOf(items)).toEqual(["this_browser"]);
  });

  it("unlocks this tab's audio before moving the queue to it", async () => {
    vi.mocked(api.queueCommandTransfer).mockClear();
    webPlayerMock.unlockAudio.mockClear();
    const [device] = transferItems([
      target({ player_id: "this_browser", hide_in_ui: true, private: true }),
    ]);

    await Promise.resolve(device.action?.());

    expect(webPlayerMock.unlockAudio).toHaveBeenCalledOnce();
    expect(api.queueCommandTransfer).toHaveBeenCalledWith(
      expect.anything(),
      "this_browser",
    );
  });

  it("keeps the queue when this tab cannot play audio", async () => {
    const { toast } = await import("vue-sonner");
    vi.mocked(api.queueCommandTransfer).mockClear();
    webPlayerMock.unlockAudio.mockResolvedValueOnce(false);
    const [device] = transferItems([
      target({ player_id: "this_browser", hide_in_ui: true, private: true }),
    ]);

    await Promise.resolve(device.action?.());

    expect(api.queueCommandTransfer).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });

  it("does not unlock audio when another tab plays for this device", async () => {
    webPlayerMock.tabMode = "controls_only";
    webPlayerMock.unlockAudio.mockClear();
    try {
      const [device] = transferItems([
        target({ player_id: "this_browser", hide_in_ui: true, private: true }),
      ]);

      expect(await targetOf(device)).toBe("this_browser");
      expect(webPlayerMock.unlockAudio).not.toHaveBeenCalled();
    } finally {
      webPlayerMock.tabMode = "sendspin";
    }
  });

  it("does not unlock audio for another player", async () => {
    webPlayerMock.unlockAudio.mockClear();
    const [attic] = transferItems([target({ player_id: "attic" })]);

    expect(await targetOf(attic)).toBe("attic");
    expect(webPlayerMock.unlockAudio).not.toHaveBeenCalled();
  });
  it("offers this device when it is the synced member the menu shows", async () => {
    api.players = Object.fromEntries(
      [
        target({ player_id: "kitchen" }),
        target({
          player_id: "this_browser",
          hide_in_ui: true,
          private: true,
          synced_to: "kitchen",
        }),
      ].map((p) => [p.player_id, p]),
    ) as unknown as typeof api.players;
    const items =
      menuEntries(
        target({ player_id: "this_browser", synced_to: "kitchen" }),
        makeQueue({ queue_id: "kitchen", active: true, items: 3 }),
        { context: "queue" },
      ).find((item) => item.label === "transfer_queue")?.subItems ?? [];

    expect(await targetsOf(items)).toEqual(["this_browser"]);
  });

  it("marks a target that leads a group with its member count", async () => {
    const [device] = transferItems([
      target({
        player_id: "this_browser",
        hide_in_ui: true,
        private: true,
        group_members: ["this_browser", "attic"],
      }),
      target({ player_id: "attic", synced_to: "this_browser" }),
    ]);

    expect(device.label).toMatch(/\+1$/);
  });
});
