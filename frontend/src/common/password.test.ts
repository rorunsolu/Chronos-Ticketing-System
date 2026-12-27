import { describe, expect, it } from "vitest";
import {
  checkPasswordRules,
  getPasswordAccess,
  meetsPasswordRules,
} from "./password";

describe("checkPasswordRules", () => {
  it.each([
    // password, length, letter, digit
    ["", false, false, false],
    ["abc", false, true, false],
    ["12345", false, false, true],
    ["abcdef", true, true, false],
    ["123456", true, false, true],
    ["abc12", false, true, true],
    ["abc123", true, true, true],
    ["ABC123", true, true, true],
    ["!!!!!!", true, false, false],
  ])("%j → length %s, letter %s, digit %s", (password, length, letter, digit) => {
    const met = Object.fromEntries(
      checkPasswordRules(password).map((rule) => [rule.id, rule.met]),
    );
    expect(met).toEqual({ length, letter, digit });
  });
});

describe("meetsPasswordRules", () => {
  it.each([
    ["abc123", true],
    ["a1b2c3d4", true],
    ["abc12", false],
    ["abcdef", false],
    ["123456", false],
  ])("%j → %s", (password, expected) => {
    expect(meetsPasswordRules(password)).toBe(expected);
  });
});

describe("getPasswordAccess", () => {
  it.each([
    ["email/password", { app_metadata: { providers: ["email"] } }, "password"],
    [
      "email/password with Google linked",
      { app_metadata: { providers: ["email", "google"] } },
      "password",
    ],
    ["Google only", { app_metadata: { providers: ["google"] } }, "oauth"],
    [
      "guest",
      { is_anonymous: true, app_metadata: { providers: ["anonymous"] } },
      "guest",
    ],
    ["guest wins over email", { is_anonymous: true, app_metadata: { providers: ["email"] } }, "guest"],
    ["no providers listed", { app_metadata: {} }, "oauth"],
  ])("%s → %s", (_label, user, expected) => {
    expect(
      getPasswordAccess(user as Parameters<typeof getPasswordAccess>[0]),
    ).toBe(expected);
  });
});
