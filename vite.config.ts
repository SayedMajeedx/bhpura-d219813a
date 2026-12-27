import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // One opaque identity for the client and SSR bundles of this build. It is not a secret.
  define: { __BOUTQ_BUILD_ID__: JSON.stringify(process.env.BOUTQ_BUILD_ID ?? "") },
  build: {
    // Order Detail is an explicitly documented temporary exception. All other
    // route chunks must remain below this ceiling.
    chunkSizeWarningLimit: 600,
  },
  environments: {
    client: {
      build: {
        rollupOptions: {
          output: {
            manualChunks(id) {
              if (id.includes("node_modules")) {
                if (id.includes("@zxing") || id.includes("jsbarcode")) {
                  return "vendor-barcode";
                }
                if (id.includes("@supabase")) {
                  return "vendor-supabase";
                }
                if (id.includes("lucide-react")) {
                  return "vendor-icons";
                }
              }
            },
          },
        },
      },
    },
    ssr: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: false,
          },
        },
      },
    },
  },
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart({
      server: {
        entry: "server",
      },
      router: {
        // Each route's loader and loading shape go with the route, not into the first chunk every
        // page loads: by default only components were split, so the storefront's first chunk
        // carried every admin page's loader and what it imports.
        codeSplittingOptions: {
          defaultBehavior: [
            ["loader"],
            ["component"],
            ["pendingComponent"],
            ["errorComponent"],
            ["notFoundComponent"],
          ],
        },
      },
    }),
    react(),
    tailwindcss(),
    {
      name: "boutq-dev-optimizer-fast",
      enforce: "post",
      config(config) {
        if (config.environments?.ssr?.optimizeDeps) {
          config.environments.ssr.optimizeDeps.noDiscovery = true;
          config.environments.ssr.optimizeDeps.include = [
            "react",
            "react/jsx-runtime",
            "react/jsx-dev-runtime",
            "react-dom",
            "react-dom/server",
            "@supabase/supabase-js",
            "aws4fetch",
            "@tanstack/react-store",
            "@tanstack/react-router",
          ];
        }
      },
      configEnvironment(name, envConfig) {
        if (name === "ssr" && envConfig.optimizeDeps) {
          envConfig.optimizeDeps.noDiscovery = true;
          envConfig.optimizeDeps.include = [
            "react",
            "react/jsx-runtime",
            "react/jsx-dev-runtime",
            "react-dom",
            "react-dom/server",
            "@supabase/supabase-js",
            "aws4fetch",
            "@tanstack/react-store",
            "@tanstack/react-router",
          ];
        }
        if (name === "client" && envConfig.optimizeDeps?.entries) {
          const entries = Array.isArray(envConfig.optimizeDeps.entries)
            ? envConfig.optimizeDeps.entries
            : [envConfig.optimizeDeps.entries];
          envConfig.optimizeDeps.entries = entries.filter(
            (entry: string) => typeof entry === "string" && !entry.includes("router"),
          );
        }
      },
    },
  ],
  server: {
    watch: {
      // Vite watches everything under the root and does not read .gitignore.
      // These folders hold build output, local toolchains (an Android SDK and
      // JDK) and other checkouts: tens of thousands of files that made the
      // Windows watcher crawl for minutes, so `npm run dev` never started.
      ignored: [
        "**/.output/**",
        "**/dist/**",
        "**/.local-tools/**",
        "**/.worktrees/**",
        "**/.wrangler/**",
        "**/apps/**",
        "**/playwright-report/**",
        "**/test-results/**",
        "**/supabase/.temp/**",
      ],
    },
  },
  resolve: {
    tsconfigPaths: true,
  },
});
