import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // appType 'spa' (default) makes the dev server fall back to index.html for
  // unknown paths, so /p/247 works in `npm run dev` without extra config.
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png', 'favicon.svg'],
      manifest: {
        name: 'Word Archive',
        short_name: 'WordArchive',
        description: 'Play the daily word puzzle and every puzzle from the archive.',
        theme_color: '#121213',
        background_color: '#121213',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the whole build (incl. the embedded word data) for full
        // offline play. The word list never changes, so this is a perfect fit.
        globPatterns: ['**/*.{js,css,html,png,svg,woff,woff2}'],
        navigateFallback: '/index.html',
      },
    }),
  ],
});
