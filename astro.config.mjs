import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';

// The page is static. Only /api/live runs on the server.
export default defineConfig({
  integrations: [react()],
  adapter: vercel(),
  server: { port: 4340 },
  devToolbar: { enabled: false },
});
