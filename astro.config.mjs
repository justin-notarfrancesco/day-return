import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import { build } from 'vite';

/** The script that asks for trains, small enough to sit inside the page. */
async function earlyScript() {
  const entry = fileURLToPath(new URL('src/components/early.ts', import.meta.url));
  const [{ output }] = await build({ configFile: false, publicDir: false, logLevel: 'warn', build: { write: false, lib: { entry, formats: ['iife'], name: 'early' } } });
  if (output.length !== 1 || output[0].code.includes('</script')) throw new Error("Couldn't build the early script");
  return `<script>${output[0].code.trim()}</script>`;
}

/**
 * Asks for trains at the top of the page's HTML, before anything else has to download. Also lists
 * the page's scripts there, so they download together. Otherwise the browser waits for
 * the stylesheet, then finds them one after another. The site has one page, and it uses every script.
 */
const startSooner = {
  name: 'start-sooner',
  hooks: {
    'astro:build:generated': async ({ dir }) => {
      const page = new URL('index.html', dir);
      const scripts = (await readdir(new URL('_astro/', dir))).filter((file) => file.endsWith('.js'));
      const links = scripts.map((file) => `<link rel="modulepreload" href="/_astro/${file}">`).join('');
      const early = await earlyScript();
      const html = await readFile(page, 'utf8');
      const next = html.replace(/<meta charset="utf-8"\s*\/?>/i, (charset) => charset + early + links);
      if (!scripts.length || next === html) throw new Error("Couldn't add the early requests and script preloads to index.html");
      await writeFile(page, next);
    },
  },
};

// The page is static. /data/live and /data/schedule run on the server.
export default defineConfig({
  integrations: [react(), startSooner],
  adapter: vercel({ maxDuration: 300 }),
  server: { port: 4340 },
  devToolbar: { enabled: false },
});
