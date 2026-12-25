import { groupSupportsVolume } from "@/helpers/player_grouping";
import { PlayerFeature, PlayerType } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { player } from "../../tests/fixtures/player";

describe("groupSupportsVolume", () => {
  const leader = player({
    player_id: "leader",
    supported_features: [PlayerFeature.VOLUME_MUTE],
    volume_control: "none",
    group_members: ["leader", "member"],
  });

  it("follows the volume of the members when the leader has none", () => {
    const member = player({ player_id: "member" });

    expect(groupSupportsVolume(leader, { leader, member })).toBe(true);
  });

  it("ignores members that are offline or have no volume", () => {
    const offline = player({ player_id: "member", available: false });
    const withoutVolume = player({
      player_id: "member",
      volume_control: "none",
    });

    expect(groupSupportsVolume(leader, { leader, member: offline })).toBe(
      false,
    );
    expect(groupSupportsVolume(leader, { leader, member: withoutVolume })).toBe(
      false,
    );
  });

  it("trusts a group player whose members the user can not see", () => {
    const group = player({
      player_id: "group",
      type: PlayerType.GROUP,
      supported_features: [PlayerFeature.VOLUME_SET],
      volume_control: "none",
      group_members: ["member"],
    });

    expect(groupSupportsVolume(group, { group })).toBe(true);
  });
});
