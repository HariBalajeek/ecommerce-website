import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type UserConfig } from "vite";

const envDir = fileURLToPath(new URL("../../", import.meta.url));

export function frontendConfig(
  portKey: "STOREFRONT_PORT" | "ADMIN_PORT",
  defaultPort: number,
  build?: UserConfig["build"],
) {
  return defineConfig(({ command, mode }) => {
    const env = loadEnv(mode, envDir, [portKey, "API_PORT"]);
    const port = Number(env[portKey] ?? defaultPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`${portKey} must be an integer between 1 and 65535.`);
    }

    return {
      envDir,
      build,
      plugins: [react(), tailwindcss()],
      resolve: { tsconfigPaths: true },
      server: { port, strictPort: true },
      define: {
        __DEFAULT_API_BASE_URL__: JSON.stringify(
          command === "serve"
            ? `http://localhost:${env.API_PORT ?? "4000"}/api/v1`
            : "/api/v1",
        ),
      },
    };
  });
}
