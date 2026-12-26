import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';

// The page is static. /data/live and /data/schedule run on the server.
export default defineConfig({
  integrations: [react()],
  adapter: vercel({ maxDuration: 300 }),
  server: { port: 4340 },
  devToolbar: { enabled: false },
});
