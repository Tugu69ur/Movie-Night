import { base } from "./base.js";

/** Web config. The Next plugin itself is layered on in apps/web/eslint.config.mjs. */
export const next = [
  ...base,
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/lib/supabase/admin*"],
              message:
                "The service-role client is server-only. Import it inside a route handler, never a component.",
            },
          ],
        },
      ],
    },
  },
];

export default next;
