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
            name: 'english-center-crm',
            modules: true,
            compatibilityDate: '2026-12-01',
            script: `import { WorkerEntrypoint } from 'cloudflare:workers';
              export class HubSoLieu extends WorkerEntrypoint {
                laySoLieu() { return { ok: true, so_lieu: { tong_hoc_vien: 17, tong_doanh_thu: 1000 } }; }
              }
              export default { fetch() { return new Response('ok'); } };`,
          },
          {
            name: 'signvn',
            modules: true,
            compatibilityDate: '2026-11-01',
            durableObjects: { NGUOI_XEM: 'NguoiXem', HOP_THU: 'HopThu' },
            script: `import { DurableObject } from 'cloudflare:workers';
              export class NguoiXem extends DurableObject { stats() { return { now: 4, today: 9, total: 29 }; } }
              export class HopThu extends DurableObject {
                list() { return this.thu || []; }
                datThu(thu) { this.thu = thu; }
              }
              export default { fetch() { return new Response('ok'); } };`,
          },
          {
            name: 'gio-le',
            modules: true,
            compatibilityDate: '2025-09-01',
            durableObjects: { ONLINE: 'Online', INBOX: 'Inbox' },
            script: `export class Online {
                async fetch(request) {
                  const sid = new URL(request.url).searchParams.get('sid');
                  return Response.json({ ok: true, n: sid ? 99 : 0, total: 150 });
                }
              }
              export class Inbox {
                async fetch(request) {
                  const xong = Number(new URL(request.url).searchParams.get('done'));
                  const rows = [['them', 0], ['them', 0], ['sua', 0], ['sua', 1], ['loi', 0], ['gopy', 0]];
                  return Response.json({ ok: true, rows: rows.map(([kind, done], i) => ({
                    id: i + 1, kind, done: done || +(xong === i + 1), n: 'Tên ' + kind, s: '#/kinh-nguyen/toi1',
                    ct: kind === 'gopy' ? 'gop-y-rieng' : '', link: kind === 'loi' ? 'javascript:alert(1)' : '/#/nha-tho/50', map: 'javascript:alert(1)',
                  })) });
                }
              }
              export default { fetch() { return new Response('ok'); } };`,
          },
        ],
      },
    }),
  ],
});
