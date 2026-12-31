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
        // Bộ đếm giả của SignVN và Lumen VN, cùng cách gọi với bản thật
        workers: [
          {
            name: 'signvn',
            modules: true,
            compatibilityDate: '2026-11-01',
            durableObjects: { NGUOI_XEM: 'NguoiXem' },
            script: `import { DurableObject } from 'cloudflare:workers';
              export class NguoiXem extends DurableObject { stats() { return { now: 4, today: 9, total: 29 }; } }
              export default { fetch() { return new Response('ok'); } };`,
          },
          {
            name: 'gio-le',
            modules: true,
            compatibilityDate: '2025-09-01',
            durableObjects: { ONLINE: 'Online' },
            script: `export class Online {
                async fetch(request) {
                  const sid = new URL(request.url).searchParams.get('sid');
                  return Response.json({ ok: true, n: sid ? 99 : 0, total: 150 });
                }
              }
              export default { fetch() { return new Response('ok'); } };`,
          },
        ],
      },
    }),
  ],
});
