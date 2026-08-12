/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'robots.txt'],
      workbox: {
        // The promo page and social-card images are for first-time visitors
        // and crawlers; keep them out of the app's offline precache.
        globIgnores: ['**/promo*', '**/share*', '**/og.png', '**/fonts/**'],
        // Never answer /promo navigations with the cached app shell — the
        // promo page is a real document, not an SPA route.
        navigateFallbackDenylist: [/^\/promo/],
      },
      manifest: {
        name: 'Ledgerline — local-first bank statement analyzer',
        short_name: 'Ledgerline',
        description:
          'Import bank CSV exports, categorize spending with rules you control, and see where your money goes. Everything stays in your browser.',
        theme_color: '#174536',
        background_color: '#edf0e8',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: false,
  },
});
