import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_CONFIG } from './src/config/appConfig';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        // One file for all libraries: after an update only our own code is loaded anew. Several files can
        // end up needing each other, depending on the order of imports, and then the app stays white
        manualChunks: (id) => (/node_modules|commonjsHelpers/.test(id) ? 'vendor' : undefined),
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A new version waits for a quiet moment, see services/appUpdate.ts
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      manifest: {
        name: APP_CONFIG.name,
        short_name: APP_CONFIG.shortName,
        description: APP_CONFIG.description,
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        theme_color: APP_CONFIG.themeColor,
        background_color: APP_CONFIG.backgroundColor,
        lang: 'de',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,wav}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        // Tapping „Pause vorbei“ opens Kilo; without a handler Android does nothing
        importScripts: ['notification-click.js'],
      },
    }),
  ],
});
