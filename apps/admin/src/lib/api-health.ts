import { useQuery } from "@tanstack/react-query";
import { healthResponseSchema } from "@ecommerce/validation";

declare const __DEFAULT_API_PORT__: string;
const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ||
  `http://localhost:${__DEFAULT_API_PORT__}/api/v1`;

export function useApiHealth() {
  return useQuery({
    queryKey: ["api-health", apiBaseUrl],
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch(`${apiBaseUrl.replace(/\/$/, "")}/health`, {
        signal,
      });
      if (!response.ok)
        throw new Error(`Health check failed with HTTP ${response.status}`);
      return healthResponseSchema.parse(await response.json()).data;
    },
  });
}
