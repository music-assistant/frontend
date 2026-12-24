import VueI18nPlugin from "@intlify/unplugin-vue-i18n/vite";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, URL } from "node:url";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import path from "path";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import vuetify, { transformAssetUrls } from "vite-plugin-vuetify";
import webfontDownload from "vite-plugin-webfont-dl";

// Vitest's module runner gets each module's AST from Rust as one string, and
// every locale compiled into one messages module passes V8's string length
// limit, so tests load only the locales they switch to.
const TRANSLATIONS = process.env.VITEST
  ? "./src/translations/{en,de,sk_SK,sr_Latn}.json"
  : "./src/translations/**";

// https://vitejs.dev/config/
export default defineConfig({
  base: "./",
  plugins: [
    vue({
      template: { transformAssetUrls },
    }),
    tailwindcss(),
    webfontDownload([
      "https://fonts.googleapis.com/css?family=Roboto:100,300,400,500,700,900&display=swap",
    ]),
    vuetify({
      autoImport: true,
      styles: {
        configFile: "src/styles/settings.scss",
      },
    }),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "public",
      filename: "sw.js",
      injectManifest: {
        // MA requires a server, so only precache the web app manifest.
        globPatterns: [],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5 MiB
      },
      includeManifestIcons: false,
      manifest: {
        name: "Music Assistant",
        short_name: "Music Assistant",
        description:
          "Music Assistant is a free, opensource Media library manager that connects to your streaming services and a wide range of connected speakers.",
        theme_color: "#181818",
        background_color: "#181818",
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
    }),
    VueI18nPlugin({
      include: [path.resolve(__dirname, TRANSLATIONS)],
    }),
    compressAssets(),
  ],
  define: { "process.env": {} },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
    extensions: [".js", ".json", ".jsx", ".mjs", ".ts", ".tsx", ".vue"],
  },
  server: {
    port: 3000,
    host: true,
  },
  optimizeDeps: {
    // Avoid dev reloads on new vuetify imports. VOverflowBtn has no CSS.
    include: ["vuetify/components/!(VOverflowBtn)", "vuetify/directives/*"],
  },
  build: {
    outDir: "./music_assistant_frontend",
    // Vite's defaults with Chrome 92 for older Cast receivers, which lack range media queries
    cssTarget: ["chrome92", "edge111", "firefox114", "safari16.4", "ios16.4"],
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name(id) {
                if (id.includes("node_modules")) {
                  if (id.includes("vuetify")) return "vuetify";
                  if (id.includes("vue-i18n") || id.includes("@intlify"))
                    return "vue-i18n";
                  if (id.includes("vue-router")) return "vue-router";
                  if (id.includes("@vueuse")) return "vueuse";
                  if (id.includes("reka-ui")) return "reka-ui";
                  if (id.includes("swiper")) return "swiper";
                  if (id.includes("lucide")) return "lucide";
                  if (id.includes("colorthief") || id.includes("color/"))
                    return "color";
                  if (
                    id.includes("@mdi/js") ||
                    id.includes("material-design-icons")
                  )
                    return "mdi";
                  if (id.includes("marked")) return "marked";
                  if (id.includes("qrcode")) return "qrcode";
                  if (id.includes("butterchurn-presets"))
                    return "butterchurn-presets";
                  if (id.includes("butterchurn")) return "butterchurn";
                }
                return null;
              },
            },
          ],
        },
      },
    },
  },
});

/**
 * Write a gzip copy next to every text file in the assets folder.
 *
 * The server picks `<file>.gz` by itself for a browser that accepts gzip.
 */
function compressAssets(): Plugin {
  const compressible = /^assets\/.*\.(js|css|svg)$/;
  // below this a compressed file saves no network packet
  const minBytes = 1400;
  return {
    name: "compress-assets",
    apply: "build",
    writeBundle: {
      order: "post",
      async handler({ dir }, bundle) {
        const files = Object.keys(bundle)
          .filter((fileName) => compressible.test(fileName))
          .map((fileName) => path.join(dir!, fileName));
        await Promise.all(
          files.map(async (file) => {
            const content = await readFile(file);
            if (content.length < minBytes) return;
            await writeFile(
              `${file}.gz`,
              await promisify(gzip)(content, { level: 9 }),
            );
          }),
        );
      },
    },
  };
}
