import type { ExhibitPresentation, MuseumDisplay } from '@/interfaces/museumScene';
import { getPlinthRadius } from './museumNavigation';

interface Placement {
  x: number;
  z: number;
  degrees: number;
  scale: number;
  baseY: number;
  mode: NonNullable<ExhibitPresentation['mode']>;
  contactZ?: number;
  isFocal?: boolean;
  checksum?: string;
  size?: [number, number, number];
}

// Local +Z faces the visitor. Measurements are post-normalization, before enlargement.
// Bind by public ID and exact GLB, never by translated titles, revision order or URL.
const PLANS = new Map<string, ReadonlyMap<string, Placement>>([
  ['phong-lich-su-quan-su-viet-nam', new Map<string, Placement>([
    // [Mẫu] Mũ bảo hộ
    ['c8a43701-5f82-4cb1-9d60-a82170000001', {
      x: -6.8, z: -6, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // [Mẫu] Bình nước dã chiến
    ['c8a43701-5f82-4cb1-9d60-a82170000002', {
      x: -8.1, z: 2.5, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // [Mẫu] Ba lô hành quân
    ['c8a43701-5f82-4cb1-9d60-a82170000003', {
      x: 7.3, z: -6, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // [Mẫu] La bàn
    ['c8a43701-5f82-4cb1-9d60-a82170000004', {
      x: 0, z: -1, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal', isFocal: true,
    }],
    // [Mẫu] Máy thông tin liên lạc
    ['c8a43701-5f82-4cb1-9d60-a82170000005', {
      x: 7.8, z: 3, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
  ])],
  ['bo-suu-tap-glb', new Map<string, Placement>([
    // Trống đồng Đông Sơn
    ['74b719c0-4828-49d1-bb7b-000000200001', {
      x: 0, z: -2.7, degrees: 0, scale: 2.32, baseY: 0.36, mode: 'floor', isFocal: true,
      checksum: 'd3d16b016076cbeb82af75dc65302ebb511ce8ff6c28c7d45e9de7d5ac75d690', size: [1.8, 1.44238, 1.8],
    }],
    // Bình rót men ngọc
    ['74b719c0-4828-49d1-bb7b-000000200002', {
      x: -6.4, z: -7.8, degrees: 10, scale: 1.47, baseY: 0.84, mode: 'pedestal',
      checksum: '8ea0624b82e7a6f1c61866b9ac96b367df9aba0381a20520ee0477e584b34d16', size: [1.78664, 2.2, 1.74672],
    }],
    // Cọc gỗ Bạch Đằng
    ['74b719c0-4828-49d1-bb7b-000000200003', {
      x: 6.7, z: -7.6, degrees: -15, scale: 1.97, baseY: 0.32, mode: 'floor',
      checksum: '1677adf9ec5e6e6aed8226f8488788ce9a7f283afb1773e40a997c1ab897e182', size: [0.46957, 2.2, 0.47092],
    }],
    // Tượng thần Shiva Chăm Pa
    ['74b719c0-4828-49d1-bb7b-000000200004', {
      x: -5.9, z: 3.45, degrees: 28, scale: 1.9, baseY: 0.39, mode: 'floor',
      checksum: '2d2e987dbd1c65a8e1af97b0aa109a3784faa5cbf4710d124421bfcc65968533', size: [1.45397, 2.2, 1.12982],
    }],
    // Tượng vua Chăm Pa
    ['74b719c0-4828-49d1-bb7b-000000200005', {
      x: 6.4, z: 3, degrees: -39, scale: 1.92, baseY: 0.39, mode: 'floor',
      checksum: 'dc8644536ae6f70727fdc8f55e939a5b85c0c8ae6454d882120ceb6a9920c64f', size: [1.11812, 2.2, 1.0463],
    }],
  ])],
  ['phong-cong-nghe-tien-tien', new Map<string, Placement>([
    // Kính viễn vọng không gian James Webb
    ['473342da-6ab4-49a7-bbfd-3f4bc801e62f', {
      x: 7.8, z: -7.8, degrees: 54, scale: 2.72, baseY: 5.15, mode: 'suspended', contactZ: .11,
      checksum: 'ea4a53f71f1e7477d8b90e30d1299b2cb33faea18acdcaf831dc9d3ebf1b7750', size: [1.8, 0.7887, 0.97062],
    }],
    // Xe tự hành Mars 2020 Perseverance
    ['ac3421eb-3705-41d4-a655-7e979966fb4a', {
      x: -5.7, z: 3.25, degrees: 35, scale: 2.22, baseY: 0.27, mode: 'floor',
      checksum: '10db7c03a5e63a5a3b3e7baa6243aa4918ba045fa8ff0a731d0217491adc727f', size: [1.56622, 1.06875, 1.8],
    }],
    // Trực thăng sao Hỏa Ingenuity
    ['8c99701b-d620-4bb3-8f24-2f2bec604a48', {
      x: 6.8, z: 4.3, degrees: -28, scale: 1.72, baseY: 0.72, mode: 'pedestal',
      checksum: '9e5a5398ab335eae7d46335085301ce46fb7de052300b645debe8bac6d39f2b5', size: [1.6048, 0.91442, 1.8],
    }],
    // Kính viễn vọng không gian Hubble
    ['e4028588-5242-40da-be3b-da4d928246f7', {
      x: -10.6, z: -5.9, degrees: 21, scale: 2.02, baseY: 0.36, mode: 'floor',
      checksum: 'e5ba4de15c7d359ac8fa1ab7e286aff42dec09c0fadae3db99252587f39fa384', size: [1.64544, 1.88684, 1.8],
    }],
    // Trạm Vũ trụ Quốc tế (ISS)
    ['efa46aa1-29cf-4dc3-91f0-528626df5b1f', {
      x: -2.45, z: -1.6, degrees: -13, scale: 3.18, baseY: 4.75, mode: 'suspended', contactZ: .295, isFocal: true,
      checksum: '70d0619a69312a45cbf740ba9a491fad854e10226dc5936c213fb1f93f063678', size: [1.8, 1.12177, 1.08034],
    }],
    // Kính viễn vọng không gian Nancy Grace Roman
    ['fc22c4c4-0b44-4cf6-8ddf-0411e6f47c6f', {
      x: 10.6, z: -1.4, degrees: -53, scale: 2.04, baseY: 0.87, mode: 'pedestal',
      checksum: 'f92b52b780eb0754a9ccefcec394194361fca59396b409e510beb7226326b471', size: [1.8, 0.68234, 1.08231],
    }],
    // Gateway – Trạm không gian quanh Mặt Trăng
    ['5130f839-bde6-47b3-a215-fbc4dea173ff', {
      x: 2.4, z: -10.7, degrees: 48, scale: 2.15, baseY: 0.32, mode: 'floor',
      checksum: 'f9f9d3470605a0764d2b13856528c93c6b71f6a247110123f0dcaf22831cbc40', size: [1.00953, 2.2, 1.69751],
    }],
  ])],
  ['phong-lich-su-viet-nam', new Map<string, Placement>([
    // Chân chạc gốm văn hóa Phùng Nguyên
    ['1626e561-a292-4e61-8abe-cdf97ec4280d', {
      x: -11, z: 7, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // Trống đồng Đông Sơn / Trống đồng Cẩm Giang
    ['3c5142b7-1bf0-46c9-9834-b04bb0dee51e', {
      x: 0, z: -4.3, degrees: 0, scale: 2.36, baseY: 0.38, mode: 'floor', isFocal: true,
      checksum: '5fb72c7108d73c215a1fcce2080e94063d07a81370f19444042c7a864b20b2e3', size: [1.8, 1.62753, 1.8],
    }],
    // Mộ thuyền Việt Khê (Bảo vật quốc gia)
    ['ace878c4-fff7-4899-b5d7-93a89eea0be9', {
      x: -12, z: -5, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // Kiếm ngắn núi Nưa / Kiếm Đông Sơn
    ['5f249cc7-7af9-45a6-983b-752a8cd90132', {
      x: -11, z: 0.9, degrees: 25, scale: 1.53, baseY: 0.8, mode: 'pedestal',
      checksum: 'e2cd05ee7572c7707de109fbdf13d2f44135890726333ac57ff61a4f55739413', size: [0.23747, 2.2, 0.22],
    }],
    // Ba pho tượng đá chùa Linh Ứng (Bảo vật quốc gia)
    ['d7c0616f-b926-4220-b7e2-14546c366678', {
      x: 0, z: -12.8, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // Bia Vĩnh Lăng – Lam Kinh (Bảo vật quốc gia)
    ['e2d125fa-b462-41c8-bd2b-1afe795ab68f', {
      x: 7.7, z: -12.5, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // Chân đèn, lư hương gốm thời Mạc (Bảo vật quốc gia)
    ['cd551632-8327-4729-a6d7-8ff8120f286e', {
      x: 12.2, z: -5.6, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // Ba khẩu thần công dưới đáy biển (Bảo vật quốc gia)
    ['72f3da79-eed8-4731-9e19-7d61e66a27bd', {
      x: 12, z: 0.6, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // Ngục trung nhật ký (Nhật ký trong tù) – Hồ Chí Minh
    ['2daa2cae-9822-49d3-bf03-2bb8558deea9', {
      x: 11, z: 7, degrees: 0, scale: 1, baseY: 1.14, mode: 'pedestal',
    }],
    // Thuyền chiến Đông Sơn (Bronze Age warship)
    ['21c41f8c-98c0-4158-82ae-6d8182ffa003', {
      x: -7.5, z: -11.4, degrees: 65, scale: 2.25, baseY: 0.35, mode: 'floor',
      checksum: '791356482e34ea1bf588874f7f0ee354f94dc9a4b09765f8b8e6c9ae8bd6783e', size: [0.77078, 1.22782, 1.8],
    }],
    // Nghê đền Vua Đinh
    ['3535ab36-def0-4d89-9b15-820e8333ec6a', {
      x: -4.65, z: 4.1, degrees: 29, scale: 1.74, baseY: 0.37, mode: 'floor',
      checksum: '62194533937a0aeae6752f7737776da9f62fbbf68191b4fb1150458950d436bc', size: [1.26935, 2.2, 0.69869],
    }],
    // Tượng gỗ sơn thời Lê (Le Dynasty statue)
    ['11297e63-a925-4a82-afe1-21ada4079fd7', {
      x: 5.2, z: 3.6, degrees: -31, scale: 1.85, baseY: 0.37, mode: 'floor',
      checksum: 'b09d2210ea234738d42ea498835419a5f1ed1a2b3c3462e00460867be8b8f5dd', size: [1.01359, 2.2, 1.06421],
    }],
  ])],
  ['phong-nghe-thuat-viet-nam', new Map<string, Placement>([
    // Align the three painting centres at 3.5 m after scaling.
    // Đám cưới chuột
    ['6e16957d-08e9-41c6-bc0f-69722b499f1b', {
      x: -16.96, z: -4.2, degrees: 90, scale: 2.25, baseY: 2.06, mode: 'wall',
      checksum: '7d4865bc0aa0b3fbb3226c42d7b174384744fbe9c1719d7bcbce5b758eb6f935', size: [1.8, 1.28335, 0.05883],
    }],
    // Bình gốm dáng ngọc hồ xuân
    ['2e339ecb-cb83-41fd-bf38-284a7ddda022', {
      x: 6.7, z: -7.5, degrees: -26, scale: 1.47, baseY: 0.87, mode: 'pedestal',
      checksum: '29bb0b38716f07324393b3f79bc882a7308259aabcb4296bffb636a900a53dbb', size: [1.17768, 2.2, 1.17352],
    }],
    // Bình gốm hoa lam vẽ thiên nga
    ['14091ad0-96b5-4b4e-a1fc-88607f28f75d', {
      x: 5.8, z: 2.2, degrees: -22, scale: 1.66, baseY: 0.77, mode: 'pedestal',
      checksum: 'e621f6d81d85de6a29d652947e4aa48949817bfb190ad27f3418566234a395cd', size: [1.52387, 2.2, 1.52387],
    }],
    // Đài thờ Mỹ Sơn E1
    ['c7a067af-6e8b-4482-a5d1-772eff05261c', {
      x: -6, z: -4, degrees: 28, scale: 2.08, baseY: 0.74, mode: 'floor',
      checksum: 'cb814f7b724597c00c450f121ca8105aea7605bb5642c247249b1ad0cfc9a940', size: [1.8, 0.34153, 1.6472],
    }],
    // Liên Hoa Đài chùa Một Cột
    ['d4699fcd-5f34-462d-b5d0-e63d871155c7', {
      x: 0.25, z: -7.3, degrees: 0, scale: 2.43, baseY: 0.31, mode: 'floor', isFocal: true,
      checksum: '2fc186bb063fff1914cbbb734a0a7ee7f3fdb70d205dfe339cd7619a33ab2963', size: [1.12797, 1.68035, 1.8],
    }],
    // Con rối gỗ Chú Tễu
    ['aa39f203-c852-40cc-a256-5e516deaf1ef', {
      x: -5.8, z: 5.1, degrees: 31, scale: 1.6, baseY: 0.64, mode: 'pedestal',
      checksum: 'b47c0f9d57d3f273e4518342f2456c65c7f4c39030cc1c9f5ff731a0e7195fcc', size: [1.32794, 2.2, 0.85719],
    }],
    // Chơi ô ăn quan
    ['c42ccffb-96f3-4b11-9cc1-910646314528', {
      x: -16.96, z: 4.2, degrees: 90, scale: 2.28, baseY: 1.96, mode: 'wall',
      checksum: '26928cf5d7124c17255e66c2e249e150c7638f5145c2c5f096e319c5b4971588', size: [1.8, 1.35389, 0.05883],
    }],
    // Vườn xuân Trung Nam Bắc
    ['6444cbb0-1e45-450b-96c5-8f78037a39a8', {
      x: 16.96, z: -4.2, degrees: -90, scale: 2.45, baseY: 2.58, mode: 'wall',
      checksum: '7dbadc090a8557bc9773d8948ed8dbe943e3ff9f30b00d61a80232bae74c7f83', size: [1.8, 0.75449, 0.06068],
    }],
  ])],
]);

export function curateDisplay(item: MuseumDisplay, slug: string): MuseumDisplay | undefined {
  const plan = PLANS.get(slug)?.get(item.id);
  if (!plan || item.isOutsideRoom || !item.position.every(Number.isFinite)
    || plan.checksum !== item.model?.checksumSha256 || item.rotation?.some(Boolean)) return;
  const { x, z, degrees, scale, baseY, mode, isFocal } = plan;
  const size = plan.size?.map(value => value * scale) as ExhibitPresentation['size'];
  const footprintRadius = size ? Math.max(.75, Math.max(size[0], size[2]) / 2 + .18) : getPlinthRadius(item);
  return { ...item, position: [x, 0, z], presentation: {
    sillZ: plan.contactZ === undefined ? undefined : plan.contactZ * scale,
    mode, yaw: degrees * Math.PI / 180, size, isFocal, scale, baseY, footprintRadius,
  } };
}
