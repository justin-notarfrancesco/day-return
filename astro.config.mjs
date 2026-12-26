import { readdir, readFile, writeFile } from 'node:fs/promises';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';

/**
 * Lists the page's scripts at the top of its HTML, so they download together. Otherwise the browser waits for
 * the stylesheet, then finds them one after another. The site has one page, and it uses every script.
 */
const preloadScripts = {
  name: 'preload-scripts',
  hooks: {
    'astro:build:generated': async ({ dir }) => {
      const page = new URL('index.html', dir);
      const scripts = (await readdir(new URL('_astro/', dir))).filter((file) => file.endsWith('.js'));
      const links = scripts.map((file) => `<link rel="modulepreload" href="/_astro/${file}">`).join('');
      const html = await readFile(page, 'utf8');
      const next = html.replace(/<meta charset="utf-8"\s*\/?>/i, (charset) => charset + links);
      if (!scripts.length || next === html) throw new Error("Couldn't add the script preloads to index.html");
      await writeFile(page, next);
    },
  },
};

// The page is static. /data/live and /data/schedule run on the server.
export default defineConfig({
  integrations: [react(), preloadScripts],
  adapter: vercel({ maxDuration: 300 }),
  server: { port: 4340 },
  devToolbar: { enabled: false },
});
