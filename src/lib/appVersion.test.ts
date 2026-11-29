import { describe, expect, it } from "vitest";
import { formatAppVersion } from "./appVersion";

describe("formatAppVersion", () => {
  it("shows the release version with its UTC build date", () => {
    expect(
      formatAppVersion({ VITE_APP_VERSION: "0.6.0", VITE_BUILD_TIME: "2026-11-29T23:30:00Z" }, "en-GB"),
    ).toBe("0.6.0 · 29 Nov 2026");
  });

  it("falls back to dev without CI metadata", () => {
    expect(formatAppVersion({}, "en-GB")).toBe("dev");
  });

  it("omits an unparseable build time", () => {
    expect(formatAppVersion({ VITE_APP_VERSION: "preview-abc1234", VITE_BUILD_TIME: "nope" }, "en-GB")).toBe(
      "preview-abc1234",
    );
  });
});
