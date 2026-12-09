# Design system

The admin and storefront consume `@ecommerce/ui/styles.css`. Tailwind utilities resolve semantic CSS variables at the component, so a subtree can change its branding without rebuilding assets. The admin uses compact controls, quiet surfaces, and violet emphasis. The storefront scopes its green branding to `.storefront` in `apps/storefront/src/branding.css`.

- **Surfaces and text** use `background`, `foreground`, `surface`, `card`, `popover`, `primary`, `secondary`, `accent`, `muted`, and their foregrounds. Use `border`, `input`, and `ring` for boundaries and focus.
- **Status** uses `success`, `warning`, `error`, and `info` foreground and surface pairs. Pair each color with text or an accessible label.
- **Typography** uses the system sans stack with Inter when installed. The defined type scale includes 12, 14, 16, and 24 px. Use regular, medium, and semibold weights.
- **Dimensions** use a 4 px spacing unit, a 36 px control minimum, a 64 px header, and 252 px expanded or 72 px collapsed sidebar. Semantic radius and shadow tokens define cards and overlays.
- **Responsive layout** uses Tailwind breakpoints at 40, 48, 64, and 80 rem. Media queries evaluate at build time. Container sizes, sidebar widths, and control sizes are runtime variables.
- **Motion** exposes 140 ms and 200 ms duration tokens. The system preference is the default and the admin can explicitly reduce or allow motion.
- **Charts** use semantic visualization colors. Include a text key or accessible data view alongside the chart.

Admin theme preferences are Light, Dark, and System. System responds to operating-system theme changes while the app is open. Radix overlays portal to the document, where the same theme tokens apply. The storefront has an independent theme scope and does not consume admin preference storage.
