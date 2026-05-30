import { spawn } from "node:child_process";

export async function runCommand(args: {
  cmd: string;
  argv: string[];
  onStdoutLine?: (line: string) => void;
  onStderrLine?: (line: string) => void;
}) {
  return await new Promise<{ exitCode: number; stdout: string; stderr: string }>(
    (resolve, reject) => {
      const child = spawn(args.cmd, args.argv, {
        shell: false,
        windowsHide: true,
      });

      let stdout = "";
      let stderr = "";
      let stdoutBuf = "";
      let stderrBuf = "";

      function flushStdout() {
        const parts = stdoutBuf.split(/\r?\n/);
        stdoutBuf = parts.pop() ?? "";
        for (const line of parts) args.onStdoutLine?.(line);
      }

      function flushStderr() {
        const parts = stderrBuf.split(/\r?\n/);
        stderrBuf = parts.pop() ?? "";
        for (const line of parts) args.onStderrLine?.(line);
      }

      child.stdout.on("data", (d) => {
        const s = d.toString();
        stdout += s;
        stdoutBuf += s;
        flushStdout();
      });

      child.stderr.on("data", (d) => {
        const s = d.toString();
        stderr += s;
        stderrBuf += s;
        flushStderr();
      });

      child.on("error", reject);

      child.on("close", (code) => {
        if (stdoutBuf) args.onStdoutLine?.(stdoutBuf);
        if (stderrBuf) args.onStderrLine?.(stderrBuf);
        resolve({ exitCode: code ?? 0, stdout, stderr });
      });
    },
  );
}

