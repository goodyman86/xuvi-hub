/**
 * Bộ quét định kỳ (Cloudflare Cron Trigger) để bắn thông báo đẩy cho các sự kiện quan trọng:
 * - Numi: đơn NCF mới, cảnh báo lệch tiền/lệch nội dung/trễ đối soát từ Apps Script, góp ý mới (dự phòng).
 * - SignVN: góp ý mới đồng bộ bù từ Durable Object HopThu.
 * - EngForKid: lượt bấm đăng ký học thử mới & nhắc buổi sáng (07:30 giờ VN) khi còn học phí / sắp hết buổi.
 */
import {
  daCoGopYGanDay,
  docTrangThaiThongBao,
  ghiTrangThaiThongBao,
  layDonDaKiemTra,
} from './co-so-du-lieu.js';
import { ghepDoiChieu, layGiaoDichAppsScript } from './doi-chieu-ngan-hang.js';
import { layDuLieuNumi } from './don-numi.js';
import { layDuLieuEngForKid } from './engforkid.js';
import { buGopYSignVN } from './gop-y-signvn.js';
import { coCauHinhPush, layDanhSachDangKyPush, sendPushNotification } from './thong-bao-day.js';

const MUI_GIO_VN = 'Asia/Ho_Chi_Minh';
const PHUT_MS = 60 * 1000;
const GIO_MS = 60 * PHUT_MS;
const NGAY_MS = 24 * GIO_MS;
const SO_CANH_BAO_LUU_TOI_DA = 200;
const GIAN_CACH_BAO_LOI_AS_MS = 60 * PHUT_MS;

const dinhDangSoVn = new Intl.NumberFormat('vi-VN');

function dinhDangTien(soTien) {
  return `${dinhDangSoVn.format(Number(soTien) || 0)}đ`;
}

function rutGonText(chuoi, toiDa = 140) {
  const sach = String(chuoi || '').replace(/\s+/g, ' ').trim();
  if (sach.length <= toiDa) return sach;
  return `${sach.slice(0, toiDa - 1).trimEnd()}…`;
}

function docGioNgayVN(mocMs) {
  const phan = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: MUI_GIO_VN,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(mocMs))
      .map((p) => [p.type, p.value])
  );
  return {
    ngayVn: `${phan.year}-${phan.month}-${phan.day}`,
    gioVn: Number.parseInt(phan.hour, 10),
    phutVn: Number.parseInt(phan.minute, 10),
  };
}

function docDanhSachKhoaDaGui(chuoiJson) {
  if (!chuoiJson) return [];
  try {
    const parsed = JSON.parse(chuoiJson);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function thuThapCanhBaoDoiChieu(dsDon, theoDon, bayGio) {
  const danhSach = [];
  for (const don of dsDon) {
    const bank = theoDon[don.id];
    if (bank?.da_kiem_tra) continue;

    if (bank && (bank.lech_tien || bank.lech_noi_dung)) {
      const cacLoi = [];
      if (bank.lech_tien) {
        cacLoi.push(`lệch tiền (Bank ${dinhDangTien(bank.as_so_tien)} ≠ Hub ${dinhDangTien(don.gia)})`);
      }
      if (bank.lech_noi_dung) {
        cacLoi.push(`lệch nội dung ("${bank.as_noi_dung}")`);
      }
      danhSach.push({
        khoa: `lech:${don.id}:${bank.dau_lech}`,
        dong: `${don.tieu_de}: ${cacLoi.join(', ')}`,
      });
      continue;
    }

    if (bank && !don.da_mo && !bank.lech_tien && !bank.lech_noi_dung) {
      const bankMs = Date.parse(bank.as_thoi_gian);
      if (Number.isFinite(bankMs) && bayGio - bankMs >= 3 * PHUT_MS) {
        danhSach.push({
          khoa: `tre-mo:${don.id}`,
          dong: `${don.tieu_de}: Bank đã báo tiền nhưng đơn chưa tự mở`,
        });
      }
    }

    if (!bank && !don.da_mo && Number.isFinite(don.tao_luc)) {
      const tuoiDon = bayGio - don.tao_luc;
      if (tuoiDon >= 10 * PHUT_MS && tuoiDon <= NGAY_MS) {
        danhSach.push({
          khoa: `cho-bank:${don.id}`,
          dong: `${don.tieu_de}: Chờ đối soát quá 10 phút chưa thấy tin ngân hàng`,
        });
      }
    }

    if (
      bank &&
      Number.isFinite(don.mo_luc) &&
      typeof bank.lech_phut_mo === 'number' &&
      bank.lech_phut_mo >= 5 &&
      bayGio - don.mo_luc <= GIO_MS
    ) {
      danhSach.push({
        khoa: `mo-tre:${don.id}:${bank.lech_phut_mo}`,
        dong: `${don.tieu_de}: Mở trễ hơn giờ Bank ${bank.lech_phut_mo} phút`,
      });
    }
  }
  return danhSach;
}

/**
 * Quét các nguồn dữ liệu và bắn Web Push cho sự kiện mới.
 * Lần chạy đầu chỉ lưu mốc baseline để tránh dội thông báo cũ.
 * @param {Record<string, any>} env
 * @param {{ bayGio?: number, fetchImpl?: typeof fetch, khongChoThuLai?: boolean }} [tuyChon]
 */
export async function quetVaGuiThongBao(
  env,
  { bayGio = Date.now(), fetchImpl = fetch, khongChoThuLai = false } = {}
) {
  if (!coCauHinhPush(env)) {
    return { ok: true, bo_qua: 'chua_cau_hinh', da_gui: 0 };
  }

  const danhSachSub = await layDanhSachDangKyPush(env, fetchImpl);
  if (danhSachSub.length === 0) {
    return { ok: true, bo_qua: 'khong_co_thiet_bi', da_gui: 0 };
  }

  const cacKhoa = [
    'numi_don_max_id',
    'numi_gop_y_max_id',
    'numi_canh_bao_da_gui',
    'numi_as_loi_luc',
    'efk_hoc_thu_tong',
    'efk_nhac_sang_ngay',
  ];
  const trangThai = await docTrangThaiThongBao(env.DB, cacKhoa);
  const capNhat = {};
  const hangDoi = [];

  const [duLieuNumi, engforkid, hopThuSignVN] = await Promise.all([
    layDuLieuNumi(env, fetchImpl).catch(() => null),
    layDuLieuEngForKid(env).catch(() => null),
    buGopYSignVN(env, bayGio).catch(() => null),
  ]);

  // 1. Numi: đơn NCF mới + đối chiếu Apps Script + góp ý mới (dự phòng)
  if (duLieuNumi?.don_numi?.da_cau_hinh && !duLieuNumi.don_numi.loi) {
    const dsDon = Array.isArray(duLieuNumi.don_numi.danh_sach)
      ? duLieuNumi.don_numi.danh_sach
      : [];
    const maxDonId = dsDon.reduce((max, don) => Math.max(max, Number(don.id) || 0), 0);

    if (trangThai.numi_don_max_id === undefined) {
      capNhat.numi_don_max_id = String(maxDonId);
    } else {
      const maxCu = Number.parseInt(trangThai.numi_don_max_id, 10) || 0;
      const donMoi = dsDon
        .filter((don) => (Number(don.id) || 0) > maxCu)
        .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));

      if (donMoi.length === 1) {
        const d = donMoi[0];
        hangDoi.push({
          title: 'Numi · Đơn NCF mới',
          body: `${d.tieu_de} · ${dinhDangTien(d.gia)} (${d.da_mo ? 'Đã mở' : 'Cần xem'})`,
          url: '/?tab=numi&muc=don_ncf',
          tag: 'numi-don-moi',
          duAn: 'numi',
        });
      } else if (donMoi.length > 1) {
        const tomTat = donMoi
          .slice(-3)
          .reverse()
          .map((d) => `${d.tieu_de} · ${dinhDangTien(d.gia)}`)
          .join('\n');
        hangDoi.push({
          title: `Numi · ${donMoi.length} đơn NCF mới`,
          body: tomTat,
          url: '/?tab=numi&muc=don_ncf',
          tag: 'numi-don-moi',
          duAn: 'numi',
        });
      }

      if (maxDonId > maxCu) {
        capNhat.numi_don_max_id = String(maxDonId);
      }
    }

    // 2. Đối chiếu Apps Script (lệch tiền, lệch nội dung, trễ đối soát)
    if (dsDon.length > 0 && env.NUMI_AS_URL && env.NUMI_AS_KEY) {
      const [nguon, daKiemTra] = await Promise.all([
        layGiaoDichAppsScript(env, { boQuaBoNho: true, fetchImpl }),
        layDonDaKiemTra(env.DB),
      ]);

      if (nguon.loi) {
        const lanBaoCu = Number.parseInt(trangThai.numi_as_loi_luc || '0', 10) || 0;
        if (bayGio - lanBaoCu >= GIAN_CACH_BAO_LOI_AS_MS) {
          hangDoi.push({
            title: 'Numi · Lỗi đối soát Apps Script',
            body: rutGonText(nguon.loi, 220),
            url: '/?tab=numi&muc=don_ncf',
            tag: 'numi-as-loi',
            duAn: 'numi',
          });
          capNhat.numi_as_loi_luc = String(bayGio);
        }
      } else {
        if (trangThai.numi_as_loi_luc) {
          capNhat.numi_as_loi_luc = '';
        }

        const theoDon = ghepDoiChieu(dsDon, nguon.danh_sach, daKiemTra);
        const canhBaoHienTai = thuThapCanhBaoDoiChieu(dsDon, theoDon, bayGio);

        if (trangThai.numi_canh_bao_da_gui === undefined) {
          capNhat.numi_canh_bao_da_gui = JSON.stringify(
            canhBaoHienTai.map((cb) => cb.khoa).slice(-SO_CANH_BAO_LUU_TOI_DA)
          );
        } else {
          const daGuiList = docDanhSachKhoaDaGui(trangThai.numi_canh_bao_da_gui);
          const tapDaGui = new Set(daGuiList);
          const canhBaoMoi = canhBaoHienTai.filter((cb) => !tapDaGui.has(cb.khoa));

          if (canhBaoMoi.length > 0) {
            const dongHien = canhBaoMoi.slice(0, 3).map((cb) => cb.dong);
            if (canhBaoMoi.length > 3) {
              dongHien.push(`Và ${canhBaoMoi.length - 3} cảnh báo khác.`);
            }
            hangDoi.push({
              title:
                canhBaoMoi.length === 1
                  ? 'Numi · Cảnh báo đối soát'
                  : `Numi · ${canhBaoMoi.length} cảnh báo đối soát`,
              body: dongHien.join('\n'),
              url: '/?tab=numi&muc=don_ncf&loc=can_xem',
              tag: 'numi-doi-chieu',
              duAn: 'numi',
            });

            const moi = [...daGuiList, ...canhBaoMoi.map((cb) => cb.khoa)].slice(
              -SO_CANH_BAO_LUU_TOI_DA
            );
            capNhat.numi_canh_bao_da_gui = JSON.stringify(moi);
          }
        }
      }
    }

    // 3. Numi: góp ý mới (dự phòng nếu trình duyệt không gọi được POST /api/gop-y)
    const dsGopYNumi = Array.isArray(duLieuNumi.gop_y_numi?.danh_sach)
      ? duLieuNumi.gop_y_numi.danh_sach
      : [];
    const maxGopYId = dsGopYNumi.reduce((max, g) => Math.max(max, Number(g.id) || 0), 0);

    if (trangThai.numi_gop_y_max_id === undefined) {
      capNhat.numi_gop_y_max_id = String(maxGopYId);
    } else {
      const maxCu = Number.parseInt(trangThai.numi_gop_y_max_id, 10) || 0;
      const gopYMoi = dsGopYNumi
        .filter((g) => (Number(g.id) || 0) > maxCu && !g.da_fix)
        .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));

      const gopYCanBao = [];
      for (const item of gopYMoi) {
        const daBaoTrucTiep = await daCoGopYGanDay(env.DB, 'numi', item.noi_dung, 60).catch(
          () => false
        );
        if (!daBaoTrucTiep) gopYCanBao.push(item);
      }

      if (gopYCanBao.length === 1) {
        hangDoi.push({
          title: 'Numi · Góp ý mới',
          body: rutGonText(gopYCanBao[0].noi_dung, 180) || 'Có góp ý mới trên Numi.',
          url: '/?tab=numi&muc=gop_y',
          tag: 'gop-y-numi',
          duAn: 'numi',
        });
      } else if (gopYCanBao.length > 1) {
        hangDoi.push({
          title: `Numi · ${gopYCanBao.length} góp ý mới`,
          body: gopYCanBao
            .slice(-2)
            .map((g) => rutGonText(g.noi_dung, 80))
            .join('\n'),
          url: '/?tab=numi&muc=gop_y',
          tag: 'gop-y-numi',
          duAn: 'numi',
        });
      }

      if (maxGopYId > maxCu) {
        capNhat.numi_gop_y_max_id = String(maxGopYId);
      }
    }
  }

  // 4. SignVN: góp ý mới đồng bộ bù từ HopThu
  if (hopThuSignVN && hopThuSignVN.vua_bu > 0) {
    hangDoi.push({
      title: 'SignVN · Góp ý mới',
      body: `Có ${hopThuSignVN.vua_bu} góp ý mới vừa đồng bộ từ Hộp thư SignVN.`,
      url: '/?tab=signvn&muc=gop_y',
      tag: 'gop-y-signvn',
      duAn: 'signvn',
    });
  }

  // 5. EngForKid: đăng ký học thử mới & nhắc sáng 07:30 giờ VN
  if (engforkid?.ok) {
    const tongHocThu = Number(engforkid.dang_ky_hoc_thu?.tong);
    if (Number.isFinite(tongHocThu)) {
      if (trangThai.efk_hoc_thu_tong === undefined) {
        capNhat.efk_hoc_thu_tong = String(tongHocThu);
      } else {
        const cu = Number.parseInt(trangThai.efk_hoc_thu_tong, 10) || 0;
        if (tongHocThu > cu) {
          const homNay = Number(engforkid.dang_ky_hoc_thu?.hom_nay) || 0;
          hangDoi.push({
            title: 'EngForKid · Đăng ký học thử mới',
            body: `Có ${tongHocThu - cu} lượt bấm đăng ký học thử mới (hôm nay: ${homNay}).`,
            url: '/?tab=engforkid',
            tag: 'engforkid-hoc-thu',
            duAn: 'engforkid',
          });
        }
        if (tongHocThu !== cu) {
          capNhat.efk_hoc_thu_tong = String(tongHocThu);
        }
      }
    }

    const { ngayVn, gioVn, phutVn } = docGioNgayVN(bayGio);
    const trongKhungSang = (gioVn > 7 || (gioVn === 7 && phutVn >= 30)) && gioVn < 11;
    if (trongKhungSang && trangThai.efk_nhac_sang_ngay !== ngayVn) {
      capNhat.efk_nhac_sang_ngay = ngayVn;
      const chuaDong = Number(engforkid.chua_dong_hoc_phi) || 0;
      const sapHet = Number(engforkid.sap_het_buoi) || 0;
      const phan = [];
      if (chuaDong > 0) phan.push(`${chuaDong} học viên chưa đóng học phí`);
      if (sapHet > 0) phan.push(`${sapHet} bé sắp hết buổi`);
      if (phan.length > 0) {
        hangDoi.push({
          title: 'EngForKid · Nhắc buổi sáng',
          body: phan.join(' · '),
          url: '/?tab=engforkid',
          tag: `engforkid-nhac-sang-${ngayVn}`,
          duAn: 'engforkid',
          urgency: 'normal',
        });
      }
    }
  }

  // Ghi checkpoint trước khi gửi để tránh lặp thông báo nếu mạng đẩy lỗi tạm thời
  if (Object.keys(capNhat).length > 0) {
    await ghiTrangThaiThongBao(env.DB, capNhat);
  }

  let tongDaGui = 0;
  let tongDaXoa = 0;
  for (const thongBao of hangDoi) {
    const kq = await sendPushNotification(env, thongBao, {
      fetchImpl,
      danhSachSan: danhSachSub,
      khongChoThuLai,
    });
    tongDaGui += kq.da_gui;
    tongDaXoa += kq.da_xoa;
  }

  return {
    ok: true,
    so_thong_bao: hangDoi.length,
    da_gui: tongDaGui,
    da_xoa: tongDaXoa,
  };
}
