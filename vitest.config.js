import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          ADMIN_PASSWORD: 'mat-khau-kiem-thu-xuvi',
          NUMI_BYPASS_KEY: 'khoa-bypass-numi-test',
        },
      },
    }),
  ],
});
