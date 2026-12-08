/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

/**
 * Public URL of the deployed site, used to make link-preview URLs absolute
 * (WhatsApp and most social sites ignore relative og:image URLs).
 * Set SITE_URL at build time, e.g. SITE_URL=https://plant.example.com npm run build.
 * Vercel, Netlify and Cloudflare Pages URLs are picked up automatically.
 */
function siteUrl(): string {
  const env = process.env;
  const url =
    env.SITE_URL ||
    (env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
    env.URL ||
    env.CF_PAGES_URL ||
    '';
  return url.replace(/\/+$/, '');
}

function socialMeta(): Plugin {
  return {
    name: 'social-meta',
    transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl()),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), socialMeta()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@sim': fileURLToPath(new URL('./sim', import.meta.url)),
    },
  },
  worker: { format: 'es' },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['sim/**/*.test.ts', 'src/**/*.test.{ts,tsx}'],
  },
});
