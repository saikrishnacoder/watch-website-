/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public origin of the site, e.g. https://horloge.watch — no trailing slash. */
  readonly VITE_SITE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.json" {
  const value: {
    particles: { x: number; y: number; size: number; dur: number; delay: number; amp: number }[];
    svgs: string[];
  };
  export default value;
}
