import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import netlify from "@netlify/vite-plugin";
import { generateOgImage } from "./scripts/generate-og.mjs";
import { generateSitemap } from "./scripts/generate-sitemap.mjs";
import { generateRss } from "./scripts/generate-rss.mjs";
import { generateResponsiveImages } from "./scripts/generate-responsive-images.mjs";

const FALLBACK_SITE_URL = "https://horloge.watch";

/**
 * Keeps public/og-image.png, public/sitemap.xml, public/robots.txt and
 * public/rss.xml in step with VITE_SITE_URL on every dev start and every
 * production build, and replaces `%SITE_URL%` in index.html with the same value.
 */
function seoAssets(siteUrl: string) {
  return {
    name: "seo-assets",
    async buildStart() {
      process.env.VITE_SITE_URL = siteUrl;
      await Promise.all([generateOgImage(), generateSitemap(), generateRss(), generateResponsiveImages()]);
    },
    async configureServer() {
      process.env.VITE_SITE_URL = siteUrl;
      await Promise.all([generateOgImage(), generateSitemap(), generateRss()]).catch((error: unknown) => {
        console.error("[seo] asset generation failed:", error);
      });
    },
    transformIndexHtml(html: string) {
      return html.replaceAll("%SITE_URL%", siteUrl);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const siteUrl = (env.VITE_SITE_URL || FALLBACK_SITE_URL).trim().replace(/\/+$/, "");

  return {
    plugins: [react(), netlify(), seoAssets(siteUrl)],
    server: { host: true, allowedHosts: true },
  };
});
