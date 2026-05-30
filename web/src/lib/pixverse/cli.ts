import { spawn } from "node:child_process";
import { getServerEnv } from "@/lib/env";

type RunResult = { stdout: string; stderr: string; exitCode: number | null };

async function run(args: string[]): Promise<RunResult> {
  const { PIXVERSE_CLI_PATH } = getServerEnv();
  const cmd = PIXVERSE_CLI_PATH || "pixverse";

  return await new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { shell: false, windowsHide: true });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (d) => {
      stdout += d.toString();
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString();
    });
    child.on("error", reject);
    child.on("close", (exitCode) => resolve({ stdout, stderr, exitCode }));
  });
}

export async function pixverseAuthStatus() {
  const result = await run(["auth", "status", "--json"]);
  if (result.exitCode !== 0) {
    throw new Error(result.stderr || "pixverse auth status failed");
  }
  return JSON.parse(result.stdout);
}

export type PixverseCreateVideoInput = {
  prompt: string;
  model?: string;
  quality?: string;
  aspectRatio?: string;
  durationSeconds?: number;
  noWait?: boolean;
};

export async function pixverseCreateVideo(input: PixverseCreateVideoInput) {
  const args = ["create", "video", "--prompt", input.prompt, "--json"];

  if (input.model) args.push("--model", input.model);
  if (input.quality) args.push("--quality", input.quality);
  if (input.aspectRatio) args.push("--aspect-ratio", input.aspectRatio);
  if (typeof input.durationSeconds === "number") {
    args.push("--duration", String(input.durationSeconds));
  }
  if (input.noWait) args.push("--no-wait");

  const result = await run(args);
  if (result.exitCode !== 0) {
    throw new Error(result.stderr || "pixverse create video failed");
  }

  return JSON.parse(result.stdout);
}

export async function pixverseTaskWait(id: string) {
  const result = await run(["task", "wait", id, "--json"]);
  if (result.exitCode !== 0) {
    throw new Error(result.stderr || "pixverse task wait failed");
  }
  return JSON.parse(result.stdout);
}

export async function pixverseAssetDownload(id: string) {
  const result = await run(["asset", "download", id, "--json"]);
  if (result.exitCode !== 0) {
    throw new Error(result.stderr || "pixverse asset download failed");
  }
  return JSON.parse(result.stdout);
}

