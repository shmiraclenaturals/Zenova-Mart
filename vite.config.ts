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
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const indexHtmlPath = path.resolve(distDir, 'index.html');
          if (fs.existsSync(distDir) && fs.existsSync(indexHtmlPath)) {
            fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '');
            if (process.env.GITHUB_ACTIONS === 'true' || process.env.NETLIFY === 'true') {
              const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');
              const staticHtml = rawHtml
                .replace(/__OG_TITLE__/g, 'Zenova Mart — Shop Smart · Cash on Delivery Pakistan')
                .replace(
                  /__OG_DESCRIPTION__/g,
                  "Zenova Mart: Pakistan's online marketplace for homeware, smart gadgets, furniture, and everyday essentials with Cash on Delivery and instant WhatsApp support."
                )
                .replace(/__OG_IMAGE__/g, './src/assets/images/product_shoe_washing_bag_1795872664971.jpg')
                .replace(/__OG_URL__/g, './');
              fs.writeFileSync(indexHtmlPath, staticHtml, 'utf8');
            }
            fs.copyFileSync(indexHtmlPath, path.resolve(distDir, '404.html'));
          }
        },
      },
    ],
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
