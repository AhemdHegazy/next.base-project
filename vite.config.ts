import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
import { componentTagger } from "lovable-tagger";

const pkg = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "./package.json"), "utf-8"),
);
const timestamp = new Date()
  .toISOString()
  .replace(/[-:T.Z]/g, "")
  .slice(0, 12);
const BUILD_VERSION = `${pkg.version}-${timestamp}`;

function buildVersionPlugin(): Plugin {
  return {
    name: "rigderp-build-version",
    transformIndexHtml(html) {
      return html.replace(/%BUILD_VERSION%/g, BUILD_VERSION);
    },
    writeBundle(options) {
      const outDir = options.dir ?? path.resolve(__dirname, "dist");
      const swPath = path.join(outDir, "service-worker.js");
      if (fs.existsSync(swPath)) {
        const content = fs.readFileSync(swPath, "utf-8");
        fs.writeFileSync(
          swPath,
          content.replace(/%BUILD_VERSION%/g, BUILD_VERSION),
        );
      }
    },
  };
}

/**
 * Build-time environment safety guard.
 *
 * Fails the build (or dev-server start) with a clear error when the API URL
 * embedded for the current mode points at the wrong environment, e.g. a
 * production build carrying a localhost/staging API URL, or a staging build
 * carrying the production API URL.
 */
const PROD_API_HOST = "erpapi.rigid-consultants.com";
const STAGING_API_HOST = "rigderpapi.next-version.net";

function envGuardPlugin(): Plugin {
  return {
    name: "rigderp-env-guard",
    configResolved(resolved) {
      const appEnv = resolved.env.VITE_APP_ENV || resolved.mode;
      const apiUrls = [
        resolved.env.VITE_API_BASE_URL,
        resolved.env.VITE_LARAVEL_API_BASE_URL,
      ].filter(Boolean);
      if (apiUrls.length === 0) return;

      const problems: string[] = [];
      for (const url of apiUrls) {
        if (appEnv === "production") {
          if (/localhost|127\.0\.0\.1/.test(url)) {
            problems.push(`production build has a localhost API URL (${url})`);
          }
          if (url.includes(STAGING_API_HOST)) {
            problems.push(`production build has the staging API URL (${url})`);
          }
        } else if (appEnv === "staging") {
          if (/localhost|127\.0\.0\.1/.test(url)) {
            problems.push(`staging build has a localhost API URL (${url})`);
          }
          if (url.includes(PROD_API_HOST)) {
            problems.push(`staging build has the production API URL (${url})`);
          }
        } else if (appEnv === "development") {
          if (url.includes(PROD_API_HOST)) {
            problems.push(
              `development is pointing at the PRODUCTION API (${url}) — use http://localhost:8000/api/v1`,
            );
          }
        }
      }

      if (problems.length > 0) {
        throw new Error(
          `[env-guard] Unsafe environment configuration (mode=${resolved.mode}, VITE_APP_ENV=${appEnv}):\n` +
            problems.map((p) => `  ERROR: ${p}`).join("\n") +
            "\nCheck .env.development / .env.staging / .env.production and any .env.local overrides.",
        );
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  define: {
    __BUILD_VERSION__: JSON.stringify(BUILD_VERSION),
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    buildVersionPlugin(),
    envGuardPlugin(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    sourcemap: mode !== "production",
    rollupOptions: {
      output: {
        entryFileNames: "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
}));
