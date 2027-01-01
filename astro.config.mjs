import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://www.dal-x.com',
  output: 'static',
  integrations: [sitemap({
    customPages: ['https://www.dal-x.com/weekly/lets-talk-about-it/'],
    filter: (page) => !page.includes('/share/') && !page.includes('/cybersecurity/replay'),
  })],
  // resvg ships a native binary; load it from node_modules instead of bundling it.
  vite: { ssr: { external: ['@resvg/resvg-js'] } },
});
