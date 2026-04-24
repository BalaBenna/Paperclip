import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as adapterUtils from "@paperclipai/adapter-utils/server-utils";
import {
  checkGeminiCliCapabilities,
  clearCapabilitiesCache,
} from "@paperclipai/adapter-gemini-local/server";

vi.mock("@paperclipai/adapter-utils/server-utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@paperclipai/adapter-utils/server-utils")>();
  return {
    ...actual,
    resolveCommandForLogs: vi.fn().mockImplementation((command: string) => Promise.resolve(command)),
    runChildProcess: vi
      .fn()
      .mockResolvedValue({ stdout: "--sandbox --sandbox=none", stderr: "", exitCode: 0, signal: null, timedOut: false }),
  };
});

describe("gemini capabilities cache", () => {
  beforeEach(() => {
    clearCapabilitiesCache();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns cached result without re-running probe on repeated calls", async () => {
    await checkGeminiCliCapabilities("gemini", "/workspace", {});
    await checkGeminiCliCapabilities("gemini", "/workspace", {});

    expect(vi.mocked(adapterUtils.runChildProcess)).toHaveBeenCalledTimes(1);
  });

  it("re-runs probe after clearCapabilitiesCache", async () => {
    await checkGeminiCliCapabilities("gemini", "/workspace", {});
    clearCapabilitiesCache();
    await checkGeminiCliCapabilities("gemini", "/workspace", {});

    expect(vi.mocked(adapterUtils.runChildProcess)).toHaveBeenCalledTimes(2);
  });

  it("re-runs probe when TTL has expired", async () => {
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValue(0);
    await checkGeminiCliCapabilities("gemini", "/workspace", {});

    nowSpy.mockReturnValue(300_001);
    await checkGeminiCliCapabilities("gemini", "/workspace", {});

    expect(vi.mocked(adapterUtils.runChildProcess)).toHaveBeenCalledTimes(2);
  });
});
