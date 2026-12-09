import { frontendConfig } from "@ecommerce/config/vite";

export default frontendConfig("ADMIN_PORT", 5174, {
  rolldownOptions: {
    output: {
      codeSplitting: {
        groups: [
          {
            name: "react-runtime",
            test: /node_modules[/](?:react|react-dom|react-router|scheduler)[/]/,
          },
          { name: "validation", test: /node_modules[/]zod[/]/ },
        ],
      },
    },
  },
});
