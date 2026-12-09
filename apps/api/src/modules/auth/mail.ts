import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Environment } from "../../config/env.js";

export interface MailMessage {
  to: string;
  subject: string;
  url: string;
}
export interface MailProvider {
  send(message: MailMessage): Promise<void>;
}

export function mailProvider(env: Environment): MailProvider | undefined {
  const directory = env.DEVELOPMENT_MAIL_DIR;
  if (!directory || env.NODE_ENV === "production") return undefined;
  return {
    async send(message) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(
        join(directory, `${randomUUID()}.json`),
        JSON.stringify(message),
        { flag: "wx", mode: 0o600 },
      );
    },
  };
}
export function mailLink(env: Environment, path: string, raw: string) {
  const url = new URL(path, env.adminOrigin);
  url.hash = new URLSearchParams({ token: raw }).toString();
  return url.toString();
}
