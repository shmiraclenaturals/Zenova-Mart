import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ and prepares GitHub Pages static assets (.nojekyll & 404.html)
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distDir = path.resolve(rootDir, 'dist');
          const distAiStudio = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAiStudio)) {
            fs.rmSync(distAiStudio, {recursive: true, force: true});
          }
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const indexHtmlPath = path.resolve(distDir, 'index.html');
          if (fs.existsSync(distDir) && fs.existsSync(indexHtmlPath)) {
            fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '');
            const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');
            let finalHtml = rawHtml
              .replace(/__OG_TITLE__/g, 'Zenova Mart — Pakistan Online Shopping & Cash on Delivery')
              .replace(
                /__OG_DESCRIPTION__/g,
                'Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast nationwide Cash on Delivery and WhatsApp order support.'
              )
              .replace(
                /__OG_IMAGE__/g,
                'https://zenovamart.indevs.in/src/assets/images/product_shoe_washing_bag_1795872664971.jpg'
              )
              .replace(/__OG_URL__/g, 'https://zenovamart.indevs.in/');

            // Inline Vite CSS bundle to avoid a render-blocking CSS network round-trip on mobile 4G
            const cssLinkMatch = finalHtml.match(
              /<link\s+rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/
            );
            if (cssLinkMatch) {
              const cssRelPath = cssLinkMatch[1];
              const cssFullPath = path.resolve(distDir, cssRelPath);
              if (fs.existsSync(cssFullPath)) {
                const cssText = fs.readFileSync(cssFullPath, 'utf8');
                finalHtml = finalHtml.replace(cssLinkMatch[0], `<style>${cssText}</style>`);
              }
            }

            fs.writeFileSync(indexHtmlPath, finalHtml, 'utf8');
            fs.copyFileSync(indexHtmlPath, path.resolve(distDir, '404.html'));
          }
        },
      },
    ],
    build: {
      sourcemap: true,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/@firebase/auth') || id.includes('node_modules/firebase/auth')) {
              return 'vendor-firebase-auth';
            }
            if (
              id.includes('node_modules/@firebase/firestore') ||
              id.includes('node_modules/firebase/firestore')
            ) {
              return 'vendor-firebase-firestore';
            }
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase-core';
            }
            if (id.includes('node_modules/lucide-react')) return 'vendor-icons';
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
