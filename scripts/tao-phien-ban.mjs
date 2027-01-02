// Tạo mã phiên bản 16 ký tự hex từ nội dung các tệp tĩnh trong public/
// và ghi đồng thời vào public/ban.txt + public/ban.js để ban-moi.js so sánh.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const goc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const thuMucPublic = path.join(goc, 'public');
const cacTep = ['index.html', 'giao-dien.css', 'dieu-khien.js', 'thong-bao-day.js', 'sw.js', 'ban-moi.js', 'theo-doi.js'];

const hash = crypto.createHash('sha256');
for (const ten of cacTep) {
  const duongDan = path.join(thuMucPublic, ten);
  hash.update(ten + '\n');
  hash.update(fs.readFileSync(duongDan));
}

const phienBan = hash.digest('hex').slice(0, 16);
fs.writeFileSync(path.join(thuMucPublic, 'ban.txt'), `${phienBan}\n`);
fs.writeFileSync(
  path.join(thuMucPublic, 'ban.js'),
  `// Tự động sinh bởi scripts/tao-phien-ban.mjs\nexport const VERSION = '${phienBan}';\n`
);

console.log(`Đã cập nhật mã phiên bản XuVi Hub: ${phienBan}`);
