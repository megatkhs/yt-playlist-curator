import { describe, expect, it } from "vitest";
import configFactory from "../cloudflare.config.js";

describe("cloudflare.config.ts SKIP_AUTH mode resolution", () => {
  it("sets SKIP_AUTH to 'true' in development mode", () => {
    const config = configFactory({ isPreview: false, mode: "development" });
    expect(config.worker.env.SKIP_AUTH).toEqual({ type: "text", value: "true" });
  });

  it("sets SKIP_AUTH to 'false' in production mode", () => {
    const config = configFactory({ isPreview: false, mode: "production" });
    expect(config.worker.env.SKIP_AUTH).toEqual({ type: "text", value: "false" });
  });

  it("sets SKIP_AUTH to 'false' when mode is undefined (fail-closed)", () => {
    const config = configFactory({ isPreview: false, mode: undefined });
    expect(config.worker.env.SKIP_AUTH).toEqual({ type: "text", value: "false" });
  });
});
