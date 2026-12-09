import { useQuery } from "@tanstack/react-query";
import { healthResponseSchema } from "@ecommerce/validation";

import { apiBaseUrl } from "../auth/client";

export function useApiHealth() {
  return useQuery({
    queryKey: ["api-health", apiBaseUrl],
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch(`${apiBaseUrl}/health`, {
        signal,
      });
      if (!response.ok)
        throw new Error(`Health check failed with HTTP ${response.status}`);
      return healthResponseSchema.parse(await response.json()).data;
    },
  });
}
