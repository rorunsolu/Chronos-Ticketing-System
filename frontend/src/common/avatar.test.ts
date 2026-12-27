import { describe, expect, it } from "vitest";
import type { UserIdentity } from "@supabase/supabase-js";
import { getAvatarUrl } from "./avatar";

const identity = (identity_data: Record<string, unknown>) =>
  ({ identity_data }) as UserIdentity;

describe("getAvatarUrl", () => {
  it.each([
    ["no user", null, undefined],
    ["email-only account", { user_metadata: {}, identities: [] }, undefined],
    [
      "avatar_url in metadata",
      { user_metadata: { avatar_url: "a.png", picture: "p.png" } },
      "a.png",
    ],
    ["picture in metadata", { user_metadata: { picture: "p.png" } }, "p.png"],
    ["empty string is ignored", { user_metadata: { avatar_url: "" } }, undefined],
    [
      "photo only on a linked identity",
      {
        user_metadata: {},
        identities: [identity({ email: "x@y.z" }), identity({ picture: "g.png" })],
      },
      "g.png",
    ],
    [
      "metadata wins over identities",
      {
        user_metadata: { avatar_url: "a.png" },
        identities: [identity({ avatar_url: "g.png" })],
      },
      "a.png",
    ],
  ])("%s", (_label, user, expected) => {
    expect(getAvatarUrl(user as Parameters<typeof getAvatarUrl>[0])).toBe(expected);
  });
});
