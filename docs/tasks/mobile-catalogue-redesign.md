# Danh sách công việc — Mobile Catalogue Redesign (TV3)

- Trạng thái: IN_PROGRESS trên checkout dự án.
- Branch: `feat/mob-catalogue-redesign` → `dev`.
- Baseline triển khai: `origin/dev@1402423279f91b3bd0884e63eeb9452345a1efd2`, fetch ngày 09/12/2026.
- Plan: [mobile-catalogue-redesign-plan.md](../plans/mobile-catalogue-redesign-plan.md).
- WBS: MOB-E2-02/03, MOB-E4-02/03 (cải tiến, không tính lại task đã merge); phối hợp TV2 cho copy OfflineRoomButton (MOB-E12-02).
- PR title: `feat(mob): redesign room list and exhibit catalogue with editorial layout`.

## 1. Mục tiêu và giới hạn

- Room List: hero charcoal, card phòng ivory, mô tả thật, CTA Catalogue/3D độc lập, tải offline giữ nguyên.
- Catalogue: context phòng, số hiện vật thật, danh sách một cột FlatList, card ảnh 4:3 contain, fallback ảnh và điều hướng Detail.
- Dùng token scoped theo Web SDD, 6 locale, dark/light, accessibility; không sửa theme global.
- Không sửa Detail, Home/Search/Settings, API, DB, router contract, Three/AR, cache service, auth hoặc E14 Maestro. Không thêm dependency, room photo giả, metadata giả hay GLB tự tải.
- Mock là dữ liệu minh họa, cần TV3 duyệt; không dùng ảnh mock trong runtime.

## 2. Bảng checkpoint và commit

| ID | Nội dung | Commit đề xuất | Trạng thái |
|---|---|---|---|
| MC-01 | Baseline và inventory | `docs(mob): add catalogue redesign plan and task checklist` | TODO |
| MC-02 | Token Heritage Editorial cục bộ | `feat(mob): add scoped heritage catalogue theme` | TODO |
| MC-03 | Surface, Hero và CTA scoped | `feat(mob): add reusable catalogue presentation primitives` | TODO |
| MC-04 | Room Card | `feat(mob): add editorial room cards` | TODO |
| MC-05 | Room List Redesign | `feat(mob): redesign visitor room list` | TODO |
| MC-06 | CTA và điều hướng | `test(mob): verify catalogue and 3d navigation actions` | TODO |
| MC-07 | Exhibit Card ảnh lớn | `feat(mob): add editorial exhibit catalogue cards` | TODO |
| MC-08 | Catalogue Layout và room header | `feat(mob): redesign exhibit catalogue with room context` | TODO |
| MC-09 | Image fallback và cache | `fix(mob): handle catalogue image failures and recycling` | TODO |
| MC-10 | Loading, Error, Empty, Offline UI | `feat(mob): unify catalogue feedback states` | TODO |
| MC-11 | Offline Room UI và localization | `fix(mob): localize offline room controls in catalogue` | TODO |
| MC-12 | Responsive, Dark Mode, A11y | `fix(mob): improve catalogue adaptive layout and accessibility` | TODO |
| MC-13 | Regression & Performance | `test(mob): cover catalogue localization cache and performance regressions` | TODO |
| MC-14 | Visual QA và bàn giao | `docs(mob): record catalogue redesign verification evidence` | TODO |

## 3. Checklist triển khai

Tất cả checkpoint theo Plan §5; code và regression test/seed đi cùng commit. Không tick trước khi có bằng chứng.

### MC-01 — Baseline và inventory

- [x] Fetch `origin/dev`, tạo nhánh từ SHA trên, kiểm hai route và cấu hình local đã có.
- [x] Mobile typecheck/lint đều exit 0; Jest 89 suite pass, 1 skip, 544 test pass, 2 skip; backend `test:seed` 16/16.
- [x] Chụp Expo Web Chromium 390×844 light của `/rooms` và Catalogue quân sự trong `%TEMP%/aura-mobile-catalogue-14024232`. Luồng thực tải 9 phòng, gọi `/rooms` và một request chi tiết sau click.
- [x] [CI Mobile baseline](https://github.com/ailabs26/ailabs-museum/actions/runs/48217967120/job/148010575404) lỗi `perf:bundle` vì CI thiếu `EXPO_PUBLIC_API_URL`. Backend, frontend và frontend E2E xanh. Native `PENDING_DEVICE`.

### MC-02 — Token Heritage Editorial cục bộ

- [ ] Tạo token theo §3.1; dùng system serif với fallback. Tính contrast từ sRGB cho ink/muted trên paper/bg, CTA foreground/background, error, charcoal text, focus trên nền liên quan. Không đổi tokens.ts global.
- [ ] Kiểm chứng: Test getCatalogueTheme light/dark đúng palette, contrast các cặp chữ thường >=4.5, control/focus >=3; mock theme OS; buildTheme cũ không đổi.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Token scoped, cả hai theme đạt các cặp test; ghi cặp chưa đạt và chỉnh trước commit.

### MC-03 — Surface, Hero và CTA scoped

- [ ] Dùng safe edges như Screen, bỏ double padding, max width 600dp, hero charcoal, hình học trang trí pointerEvents none/hidden a11y. Dùng text/Pressable hiện có qua style cục bộ; CTA 48dp, wrap. Không override ThemeContext hoặc global Screen.
- [ ] Kiểm chứng: Render hero title role header, description null không tạo khoảng trống, decorator không accessible, children render, safe edges và theme đổi.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Primitive dùng được độc lập và không thay màn khác.

### MC-04 — Room Card

- [ ] Tạo card paper, name/description CMS, hai link độc lập và slot offline. CTA Catalogue chính, 3D phụ; không ảnh/count giả, title không hardcode. Cùng commit thêm seed cho label mới và allowlist nếu có t literal.
- [ ] Kiểm chứng: Room có/không description; id/slug dài; assert href 2 route đúng, hai hành động độc lập, không GLB/query/ảnh, offline slot có thể truy cập.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Card render với DTO hiện có, touch target >=48dp.

### MC-05 — Room List Redesign

- [ ] Giữ ScrollView ổn định, key room.id; truyền localized room và OfflineRoomButton name/slug, không locale key; giữ query, trạng thái hiện tại trước MC-10. Thêm copy hero vào seed. Bảo toàn thứ tự API, không request detail mỗi card.
- [ ] Kiểm chứng: RNTL room list có 2 phòng, localize name/desc, click Catalogue/3D đúng href; offline child không remount khi locale đổi; không gọi detail. Kiểm query cache và state cũ.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Route thật dùng editorial cards, download không bị abort do scroll virtualization.

### MC-06 — CTA và điều hướng

- [ ] Kiểm Link asChild nếu dùng phải có một accessible target; không nested pressable; kiểm Back từ Catalogue về Room List, giữ slug, không push nhầm phòng. Không thêm deep link feature. Nếu test phát hiện lỗi sửa cùng slice.
- [ ] Kiểm chứng: Test link props/press route, tên phòng trùng nhau vẫn đúng slug, target 48dp, tải offline không trigger navigation; Back thực ghi device pending nếu mock không đủ.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Hai đường đi rõ ràng, không tác dụng phụ khi tải offline.

### MC-07 — Exhibit Card ảnh lớn

- [ ] Khung 4:3 contain, caption/name/body, affordance Xem chi tiết; 1 Pressable gọi onSelect(id), ảnh trang trí tránh đọc lặp; placeholder null. Không thêm taxonomy/badge giả. Cùng commit key/hint mới.
- [ ] Kiểm chứng: Test image null, URL có thật fixture, onSelect đúng ID một lần, label tên localized, text dài và không nested button.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Ảnh lớn, không crop, không tự load model.

### MC-08 — Catalogue Layout và room header

- [ ] Giữ props onSelect, header optional; useMemo sort bản sao theo displayOrder/id, localized projection. ListHeaderComponent hero tên/mô tả/số thật và CTA 3D. Không remount list do locale, không ScrollView lồng. Chỉ một padding. Giữ empty/error trước MC-10.
- [ ] Kiểm chứng: Test 3 exhibit cùng order tie, freeze input, count đúng, null desc, header có tên phòng, route params, locale giữ cache và list identity. Assert no API per card.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Catalogue hoàn chỉnh, back/route giữ nguyên, không tab giả.

### MC-09 — Image fallback và cache

- [ ] Thêm onError fallback, reset theo exhibit.id + URL, recyclingKey phù hợp, cachePolicy memory-disk nếu kiểm đúng policy; không retry loop, không full-size preload hàng loạt. Giữ aspectRatio và accessibility khi lỗi.
- [ ] Kiểm chứng: Fire onError → placeholder cùng frame; rerender locale giữ lỗi; URL mới → image mới; missing URL không gọi Image; không thêm fetch/GLB.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Ảnh hỏng không gây layout jump hoặc hiện ảnh item khác.

### MC-10 — Loading, Error, Empty, Offline UI

- [ ] Chuẩn hóa state theo §3.4, giữ header khi có room, empty catalogue vẫn có CTA 3D, stale data không bị che; error generic, refetch đúng query. Không thay OfflineAware global.
- [ ] Kiểm chứng: Test fetching vs paused, no-data error retry, success empty, stale error với cache, null description, offline không cache; không raw error/flash empty.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Mọi state có copy locale và hành động đúng, không crash.

### MC-11 — Offline Room UI và localization

- [ ] Giữ feature flag/filesystem/observer key/start/cancel/abort/invalidations. Dịch labels, progress {done}/{total}, partial failure {failed}/{total}, generic error; formatNumber. Lưu trạng thái lỗi dạng code/count, không lưu bản dịch cũ; không show cause.message raw. Giữ trạng thái tải khi locale đổi, không gọi start thêm. Không hứa ảnh/audio offline. Nếu TV2 không duyệt, giữ control gốc và ghi blocker UI riêng.
- [ ] Kiểm chứng: Mock deferred prefetch: đổi locale, progress tiếp tục, cancel abort, no new request; downloaded status dựa cache; unavailable web ẩn; offline disabled; partial/error toast không leak raw.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Không đổi semantics hoặc cache; review TV2, label 6 locale.

### MC-12 — Responsive, Dark Mode, A11y

- [ ] Kiểm 320/360/390/430/768dp, fontScale 1/1.3/2, portrait/landscape; CTA wrap, không fixed height cho chữ, 48dp, contrast, focus keyboard web, reduced motion (không thêm animation); role header/button/link; locale CJK/FR dài, không gắn language sai cho fallback.
- [ ] Kiểm chứng: Test props role/label/state, style minHeight, no text clipping forced; token contrast tests. Visual/manual font scale và screen reader ghi PENDING_DEVICE nếu thiếu.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Không overflow ở viewport kiểm được; không claim WCAG audit đầy đủ.

### MC-13 — Regression & Performance

- [ ] Test 6 locale mounted, cache offline, all states, identity/order, navigation, explicit offline only. Fixture 100–200 exhibits cho list virtualization (không claim FPS từ Jest); benchmark baseline/after cùng máy và dataset, đo scroll/first content, requests, memory nếu có. Mục tiêu không tăng request room/GLB/audio; không giảm mượt rõ rệt, p95 frame time so baseline trên thiết bị cùng điều kiện. Không đặt FPS tuyệt đối nếu chưa đo.
- [ ] Kiểm chứng: Assert no extra query on locale, no model/audio load before explicit action, no duplicate navigation; compare fixture large count/ordering. Full regression suites và seed guard.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: Log thực có pass/fail/skip, không fake timing; ghi baseline delta và blocker.

### MC-14 — Visual QA và bàn giao

- [ ] Chụp Room List/Catalogue light/dark, 320/390/768dp, 6 locale, loading/error/empty/offline, missing image; Android/iOS thật khi có. Đối chiếu mock, ghi khác biệt có lý do. Chạy quality gates trên HEAD cuối, git diff origin/dev...HEAD --stat, diff --check, status. Ghi seed triển khai riêng, không seed live DB.
- [ ] Kiểm chứng: Review checklist và diff; không cần RED cho docs. Nếu QA phát hiện lỗi code, sửa ở commit fix có test trước bàn giao; không đánh dấu pass khi chưa chạy.
- [ ] Chạy gate tập trung trong Plan; ghi kết quả và SHA.
- [ ] Đạt AC: PR review-ready nếu gates xanh hoặc blocker đã được review; native QA không có máy ghi PENDING_DEVICE.

## 4. Ma trận nghiệm thu

| ID | Kịch bản | Kết quả mong đợi | Evidence |
|---|---|---|---|
| AC-01 | Room List có dữ liệu | Tên/mô tả theo CMS, đúng thứ tự, không ảnh/count giả | TODO |
| AC-02 | Chọn CTA Catalogue / 3D | Chính xác slug và route; không kích hoạt cùng lúc | TODO |
| AC-03 | Catalogue có dữ liệu | Header phòng, count đúng, sort order/id, ảnh contain 4:3 | TODO |
| AC-04 | Ảnh thiếu/hỏng / đổi URL | Placeholder ổn định, không loop, URL mới có thể render | TODO |
| AC-05 | Chạm Exhibit Card / Back | Detail nhận exhibitId + slug; Back về đúng màn | TODO |
| AC-06 | Loading / error / retry / empty | Copy locale, đúng state, không raw server error | TODO |
| AC-07 | Offline có cache / chưa cache | Giữ dữ liệu stale; chưa cache thông báo; không spinner vô hạn | TODO |
| AC-08 | Offline download/cancel/partial | Explicit click; giữ progress khi locale đổi; không đổi service; flag/web giữ nguyên | TODO / TV2 review |
| AC-09 | VI EN FR ZH KO JA | Copy và CMS fallback đúng, không refetch phòng vì locale | TODO |
| AC-10 | Font scale 1/1.3/2, 320–768dp | CTA wrap, touch 48dp, không overflow/truncate quan trọng | TODO / thiết bị |
| AC-11 | Light/Dark, screen reader | Contrast đo thực, roles/labels/hints, thứ tự focus | TODO / thiết bị |
| AC-12 | Catalogue 100–200 fixtures | FlatList virtualization, order ổn định, không request GLB/audio | TODO |
| AC-13 | Translation seed | Đủ 6 locale, key/VI/placeholder parity, Admin preservation | TODO |
| AC-14 | Regression & performance | Gates pass; đo baseline/after cùng thiết bị; không claim từ mock | TODO |

## 5. Ma trận visual QA / device

| Môi trường | Viewport / điều kiện | Bằng chứng cần ghi | Trạng thái |
|---|---|---|---|
| Expo Web (nếu chạy được) | 320/390/768dp, light/dark, keyboard | Screenshot + route check; không thay native QA | TODO |
| Android emulator | 360/430dp, 6 locale, font scale, offline/download | Video/screenshot, logs | TODO |
| Android thật | FPS/scroll/RAM, TalkBack, network slow/offline | Model/OS, build, dataset, số đo | PENDING_DEVICE nếu thiếu |
| iOS thật hoặc simulator phù hợp | Safe area, Back, font scale, VoiceOver | Model/OS, build, screenshots | PENDING_DEVICE nếu thiếu |
| CMS dev/staging được phép | 6 locale, seed key và override | Response đã lược bỏ dữ liệu nhạy cảm | PENDING_ENV nếu thiếu |

## 6. Evidence ledger

Ghi lệnh thật, exit code, pass/fail/skip, môi trường, SHA và lý do gộp/no-op. Không dùng kết quả PR #248 làm chứng cứ cho PR này. Không khẳng định CI pass của baseline khi chưa xem lại.

| Checkpoint | Commit SHA | Lệnh / kết quả | Blocker / evidence | Trạng thái |
|---|---|---|---|---|
| MC-01 | Commit tài liệu baseline | Typecheck/lint exit 0; Jest 544 pass/2 skip; seed 16/16 | Expo Web 390×844; CI Mobile thiếu `EXPO_PUBLIC_API_URL`; native `PENDING_DEVICE` | PASS local |
| MC-02 | — | Chưa chạy | — | TODO |
| MC-03 | — | Chưa chạy | — | TODO |
| MC-04 | — | Chưa chạy | — | TODO |
| MC-05 | — | Chưa chạy | — | TODO |
| MC-06 | — | Chưa chạy | — | TODO |
| MC-07 | — | Chưa chạy | — | TODO |
| MC-08 | — | Chưa chạy | — | TODO |
| MC-09 | — | Chưa chạy | — | TODO |
| MC-10 | — | Chưa chạy | — | TODO |
| MC-11 | — | Chưa chạy | — | TODO |
| MC-12 | — | Chưa chạy | — | TODO |
| MC-13 | — | Chưa chạy | — | TODO |
| MC-14 | — | Chưa chạy | — | TODO |

## 7. Quality gates

```bash
cd mobile
npm run typecheck
npm run lint
npm test -- --runInBand
npm run perf:bundle
cd ../back-end
npm run typecheck
npm run lint
npm run test:seed
cd ..
git diff origin/dev...HEAD --stat
git diff --check
git status --short
```

- [ ] Baseline và HEAD cuối được ghi; số lượng tests pass/skip/fail thật.
- [ ] Seed coverage cập nhật cho key/caller mới; kiểm lỗi lịch sử có tái hiện không. Không chạy seed live DB.
- [ ] Regression i18n, room queries, offline, Detail navigation, image/cache; ghi performance trace thực nếu có.
- [ ] Kiểm không thay đổi route, roomKeys, API, engine, theme global hoặc cấu hình env ngoài phạm vi.
- [ ] Review TV2 nếu sửa OfflineRoomButton; nếu không có review thì ghi phần copy offline chưa hoàn tất.
- [ ] Screenshot light/dark, long locale, missing image và states; xác nhận mock khác runtime chỗ nào.
- [ ] Tất cả commit nhỏ buildable; no-op/gộp có lý do; không commit artifacts hoặc .env.
- [ ] PR description tiếng Việt có scope, test evidence, pending device/CMS, review; không tự push/merge.

## 8. Bàn giao

Quyết định cần duyệt: dùng list một cột ảnh lớn, motif hình học thay ảnh phòng, CTA Catalogue trước 3D, giữ native tab/Stack chrome, token editorial scoped, không thêm font. Nếu thiếu máy hoặc tài khoản môi trường, ghi rõ `PENDING_DEVICE`/`PENDING_ENV`, không đánh dấu nghiệm thu xong. PR sau: Mobile Exhibit Detail & Media Redesign; audio offline cache nằm ở PR sau, không gộp vào Catalogue.
