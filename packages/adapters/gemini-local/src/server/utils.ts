import { resolveCommandForLogs, runChildProcess } from "@paperclipai/adapter-utils/server-utils";

// 5 minutes: long enough to avoid repeated probe overhead under burst load,
// short enough that a CLI reinstall or version bump is picked up without
// requiring a process restart.
const CAPABILITIES_CACHE_TTL_MS = 300_000;

type CapabilitiesCacheEntry = {
  result: { supportsSandbox: boolean };
  cachedAt: number;
};

const capabilitiesCache = new Map<string, CapabilitiesCacheEntry>();

/**
 * @internal — exported for test isolation only; not part of the public adapter API.
 */
export function clearCapabilitiesCache(): void {
  capabilitiesCache.clear();
}

export function firstNonEmptyLine(text: string): string {
  return (
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean) ?? ""
  );
}

export async function checkGeminiCliCapabilities(
  command: string,
  cwd: string,
  env: NodeJS.ProcessEnv
): Promise<{ supportsSandbox: boolean }> {
  const cacheKey = await resolveCommandForLogs(command, cwd, env);
  const cached = capabilitiesCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < CAPABILITIES_CACHE_TTL_MS) {
    return cached.result;
  }

  try {
    const probe = await runChildProcess(
      `gemini-caps-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      command,
      ["--help"],
      {
        cwd,
        env: env as Record<string, string>,
        timeoutSec: 5,
        graceSec: 2,
        onLog: async () => {},
      }
    );
    const output = [probe.stdout, probe.stderr].join("\n");
    const result = { supportsSandbox: output.includes("--sandbox") };
    capabilitiesCache.set(cacheKey, { result, cachedAt: Date.now() });
    return result;
  } catch {
    // Transient failure — do not cache so the next call retries cleanly.
    return { supportsSandbox: false };
  }
}
