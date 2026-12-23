/**
 * CSS Mantine nạp ngay từ đầu: nền (baseline, biến, global) + component mà trang khách và layout chung dùng.
 * Thay cho `@mantine/core/styles.css` (cả gói ~250 kB, chặn render) để trang khách không tải CSS chỉ admin cần.
 *
 * - Dùng bản `.layer.css` (`@layer mantine`): CSS của app (không layer) luôn thắng Mantine bất kể thứ tự tải,
 *   nên CSS admin tải muộn trong chunk lazy không đè được style tùy biến của app.
 * - Giữ thứ tự như `styles.css` của Mantine (phần nền trước, rồi đến component): trong cùng layer, file sau thắng.
 * - Danh sách sinh/kiểm bằng `npm run check:mantine-css`. Dùng component Mantine mới ở trang khách mà quên thêm
 *   CSS ở đây thì script báo lỗi (component vẫn chạy nhưng mất style cho tới khi admin được mở).
 */
import '@mantine/core/styles/baseline.layer.css';
import '@mantine/core/styles/default-css-variables.layer.css';
import '@mantine/core/styles/global.layer.css';
import '@mantine/core/styles/ScrollArea.layer.css';
import '@mantine/core/styles/UnstyledButton.layer.css';
import '@mantine/core/styles/VisuallyHidden.layer.css';
import '@mantine/core/styles/Paper.layer.css';
import '@mantine/core/styles/Overlay.layer.css';
// Popover, Flex, FloatingIndicator thuộc phần nền: hiện chỉ admin dùng nhưng phải đứng trước component
// (vd. dropdown Combobox mang cả class Popover), nên nạp ở đây để giữ đúng thứ tự gốc.
import '@mantine/core/styles/Popover.layer.css';
import '@mantine/core/styles/Loader.layer.css';
import '@mantine/core/styles/ActionIcon.layer.css';
import '@mantine/core/styles/CloseButton.layer.css';
import '@mantine/core/styles/Group.layer.css';
import '@mantine/core/styles/ModalBase.layer.css';
import '@mantine/core/styles/Input.layer.css';
import '@mantine/core/styles/Flex.layer.css';
import '@mantine/core/styles/FloatingIndicator.layer.css';
import '@mantine/core/styles/Alert.layer.css';
import '@mantine/core/styles/Text.layer.css';
import '@mantine/core/styles/Anchor.layer.css';
import '@mantine/core/styles/Combobox.layer.css';
import '@mantine/core/styles/InlineInput.layer.css';
import '@mantine/core/styles/CheckboxCard.layer.css';
import '@mantine/core/styles/CheckboxIndicator.layer.css';
import '@mantine/core/styles/Checkbox.layer.css';
import '@mantine/core/styles/Badge.layer.css';
import '@mantine/core/styles/Burger.layer.css';
import '@mantine/core/styles/Button.layer.css';
import '@mantine/core/styles/Card.layer.css';
import '@mantine/core/styles/Center.layer.css';
import '@mantine/core/styles/Container.layer.css';
import '@mantine/core/styles/Drawer.layer.css';
import '@mantine/core/styles/Modal.layer.css';
import '@mantine/core/styles/Notification.layer.css';
import '@mantine/core/styles/Progress.layer.css';
import '@mantine/core/styles/SimpleGrid.layer.css';
import '@mantine/core/styles/Stack.layer.css';
import '@mantine/core/styles/Title.layer.css';
import '@mantine/notifications/styles.layer.css';
