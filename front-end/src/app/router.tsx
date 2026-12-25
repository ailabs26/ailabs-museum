import { Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Container, Text, Title, Stack } from '@mantine/core';
import { PublicLayout } from '@/layouts/PublicLayout';
import { RequireAuth } from '@/core/auth/RequireAuth';
import { HomePage } from '@/pages/client/HomePage';
import { RequirePermission } from '@/core/auth/RequirePermission';
import { PERMISSIONS } from '@/core/auth/permissions';
import { PublicLocaleProvider } from '@/core/i18n/public-locale';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ExhibitShortLinkPage } from '@/pages/client/ExhibitShortLinkPage';
import { PageLoader } from '@/shared/components/feedback/PageLoader';
import { lazyPage } from './lazy-page';

// Trang khách ngoài trang chủ: tách chunk để khách vào trang chủ (đa số) không phải tải code Bộ sưu tập, Chi tiết, Tour.
// Trang chủ và trang link ngắn QR (rất nhỏ, chỉ chuyển hướng) giữ trong bundle chính để không thêm một lượt chờ chunk.
const CollectionPage = lazyPage(() => import('@/pages/client/CollectionPage'), 'CollectionPage');
const ExhibitDetailPage = lazyPage(() => import('@/pages/client/ExhibitDetailPage'), 'ExhibitDetailPage');
const MuseumPage = lazyPage(() => import('@/pages/MuseumPage'), 'MuseumPage');
const PostsListPage = lazyPage(() => import('@/pages/client/PostsListPage'), 'PostsListPage');
const PostDetailPage = lazyPage(() => import('@/pages/client/PostDetailPage'), 'PostDetailPage');
const NewsletterConfirmPage = lazyPage(() => import('@/pages/client/NewsletterConfirmPage'), 'NewsletterConfirmPage');
const PrivacyPage = lazyPage(() => import('@/pages/client/PrivacyPage'), 'PrivacyPage');
const NewsletterUnsubscribePage = lazyPage(() => import('@/pages/client/NewsletterUnsubscribePage'), 'NewsletterUnsubscribePage');

/**
 * Sau khi trang đầu vẽ xong, tải trước chunk Bộ sưu tập và Chi tiết lúc trình duyệt rảnh: đây là hai bước đi tiếp phổ biến
 * nhất, nên chuyển trang vẫn tức thì. Không tải trước Tour (nặng hơn, chỉ cần khi khách chủ động mở 3D).
 */
function usePreloadPublicPages() {
  useEffect(() => {
    const preload = () => { CollectionPage.preload(); ExhibitDetailPage.preload(); };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(preload, { timeout: 5000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(preload, 2000);
    return () => window.clearTimeout(id);
  }, []);
}

// Toàn bộ khu vực CMS tách khỏi bundle chính: khách tham quan không phải tải code quản trị.
const AdminLayout = lazyPage(() => import('@/layouts/AdminLayout'), 'AdminLayout');
const LoginPage = lazyPage(() => import('@/pages/admin/LoginPage'), 'LoginPage');
const DashboardPage = lazyPage(() => import('@/pages/admin/DashboardPage'), 'DashboardPage');
const RoomsPage = lazyPage(() => import('@/pages/admin/RoomsPage'), 'RoomsPage');
const ExhibitsPage = lazyPage(() => import('@/pages/admin/ExhibitsPage'), 'ExhibitsPage');
const ExhibitPreviewPage = lazyPage(() => import('@/pages/admin/ExhibitPreviewPage'), 'ExhibitPreviewPage');
const MediaPage = lazyPage(() => import('@/pages/admin/MediaPage'), 'MediaPage');
const UsersPage = lazyPage(() => import('@/pages/admin/UsersPage'), 'UsersPage');
const RolesPage = lazyPage(() => import('@/pages/admin/RolesPage'), 'RolesPage');
const PermissionMatrixPage = lazyPage(() => import('@/pages/admin/PermissionMatrixPage'), 'PermissionMatrixPage');
const PermissionsPage = lazyPage(() => import('@/pages/admin/PermissionsPage'), 'PermissionsPage');
const AuditPage = lazyPage(() => import('@/pages/admin/AuditPage'), 'AuditPage');
const ModerationPage = lazyPage(() => import('@/pages/admin/ModerationPage'), 'ModerationPage');
const ReportsPage = lazyPage(() => import('@/pages/admin/ReportsPage'), 'ReportsPage');
const PostsPage = lazyPage(() => import('@/pages/admin/PostsPage'), 'PostsPage');
const PostEditorPage = lazyPage(() => import('@/pages/admin/PostEditorPage'), 'PostEditorPage');
const PostCommentsPage = lazyPage(() => import('@/pages/admin/PostCommentsPage'), 'PostCommentsPage');
const TranslationsPage = lazyPage(() => import('@/pages/admin/TranslationsPage'), 'TranslationsPage');
const ApiKeysPage = lazyPage(() => import('@/pages/admin/ApiKeysPage'), 'ApiKeysPage');
const AiAssistantPage = lazyPage(() => import('@/pages/admin/AiAssistantPage'), 'AiAssistantPage');
const SettingsPage = lazyPage(() => import('@/pages/admin/SettingsPage'), 'SettingsPage');
const RoomQrPrintPage = lazyPage(() => import('@/pages/admin/RoomQrPrintPage'), 'RoomQrPrintPage');

/** Hiển thị khi tài khoản đăng nhập nhưng thiếu quyền xem màn hình quản trị. */
function NoAccess() {
  return (
    <Container size="md" py={80}>
      <Stack align="center" ta="center">
        <Title order={3}>Không đủ quyền</Title>
        <Text c="dimmed">Tài khoản của bạn không có quyền truy cập mục này.</Text>
      </Stack>
    </Container>
  );
}

/** Bảng định tuyến toàn ứng dụng (public + admin). */
export function AppRouter() {
  usePreloadPublicPages();
  return (
    <Routes>
      {/* Client công khai */}
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="collection" element={<CollectionPage />} />
        <Route path="collection/:roomSlug/exhibits/:exhibitId" element={<ExhibitDetailPage />} />
        <Route path="e/:exhibitId" element={<ExhibitShortLinkPage />} />
        <Route path="tour" element={<MuseumPage />} />
        <Route path="tour.html" element={<MuseumPage />} />
        <Route path="posts" element={<PostsListPage />} />
        <Route path="posts/:slug" element={<PostDetailPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="newsletter/confirm" element={<NewsletterConfirmPage />} />
        <Route path="newsletter/unsubscribe" element={<NewsletterUnsubscribePage />} />
      </Route>

      {/* Đăng nhập CMS (ngoài guard) */}
      <Route path="/admin/login" element={<Suspense fallback={<PageLoader />}><LoginPage /></Suspense>} />

      {/* Khu vực quản trị (yêu cầu đăng nhập) */}
      <Route path="/admin" element={<RequireAuth />}>
        <Route element={<Suspense fallback={<PageLoader />}><AdminLayout /></Suspense>}>
          <Route index element={<DashboardPage />} />
          <Route
            path="rooms"
            element={
              <RequirePermission anyOf={[PERMISSIONS.ROOM_READ]} fallback={<NoAccess />}>
                <RoomsPage />
              </RequirePermission>
            }
          />
          <Route
            path="rooms/:id/qr"
            element={
              <RequirePermission allOf={[PERMISSIONS.ROOM_READ, PERMISSIONS.EXHIBIT_READ]} fallback={<NoAccess />}>
                <RoomQrPrintPage />
              </RequirePermission>
            }
          />
          <Route
            path="exhibits"
            element={
              <RequirePermission anyOf={[PERMISSIONS.EXHIBIT_READ]} fallback={<NoAccess />}>
                <ExhibitsPage />
              </RequirePermission>
            }
          />
          <Route
            path="exhibits/:id/preview"
            element={
              <RequirePermission anyOf={[PERMISSIONS.EXHIBIT_READ]} fallback={<NoAccess />}>
                <ExhibitPreviewPage />
              </RequirePermission>
            }
          />
          <Route
            path="media"
            element={
              <RequirePermission anyOf={[PERMISSIONS.MEDIA_UPLOAD]} fallback={<NoAccess />}>
                <MediaPage />
              </RequirePermission>
            }
          />
          <Route
            path="translations"
            element={
              <RequirePermission anyOf={[PERMISSIONS.TRANSLATION_READ]} fallback={<NoAccess />}>
                <TranslationsPage />
              </RequirePermission>
            }
          />
          <Route
            path="api-keys"
            element={
              <RequirePermission anyOf={[PERMISSIONS.APIKEY_READ]} fallback={<NoAccess />}>
                <ApiKeysPage />
              </RequirePermission>
            }
          />
          <Route
            path="ai-assistant"
            element={
              <RequirePermission anyOf={[PERMISSIONS.APIKEY_READ]} fallback={<NoAccess />}>
                <AiAssistantPage />
              </RequirePermission>
            }
          />
          <Route
            path="moderation"
            element={
              <RequirePermission anyOf={[PERMISSIONS.REVISION_PUBLISH]} fallback={<NoAccess />}>
                <ModerationPage />
              </RequirePermission>
            }
          />
          <Route
            path="reports"
            element={
              <RequirePermission anyOf={[PERMISSIONS.REPORT_READ]} fallback={<NoAccess />}>
                <ReportsPage />
              </RequirePermission>
            }
          />
          <Route
            path="posts"
            element={
              <RequirePermission anyOf={[PERMISSIONS.POST_READ]} fallback={<NoAccess />}>
                <PostsPage />
              </RequirePermission>
            }
          />
          {/* `new` và `:id` dùng chung một route để lần lưu đầu (tạo bài) không dựng lại trình soạn thảo. */}
          <Route
            path="posts/:id"
            element={
              <RequirePermission anyOf={[PERMISSIONS.POST_READ]} fallback={<NoAccess />}>
                <PostEditorPage />
              </RequirePermission>
            }
          />
          <Route
            path="post-comments"
            element={
              <RequirePermission anyOf={[PERMISSIONS.COMMENT_MODERATE]} fallback={<NoAccess />}>
                <PostCommentsPage />
              </RequirePermission>
            }
          />
          {/* Phiên của chính mình: mọi tài khoản đăng nhập đều xem được, không cần permission. */}
          <Route path="settings" element={<Navigate to="/admin/settings/profile" replace />} />
          <Route path="settings/:tab" element={<SettingsPage />} />
          {/* Link cũ trước khi gom vào trang Cài đặt. */}
          <Route path="sessions" element={<Navigate to="/admin/settings/sessions" replace />} />
          <Route path="change-password" element={<Navigate to="/admin/settings/password" replace />} />
          <Route
            path="users"
            element={
              <RequirePermission anyOf={[PERMISSIONS.USER_READ]} fallback={<NoAccess />}>
                <UsersPage />
              </RequirePermission>
            }
          />
          <Route
            path="roles"
            element={
              <RequirePermission anyOf={[PERMISSIONS.ROLE_READ]} fallback={<NoAccess />}>
                <RolesPage />
              </RequirePermission>
            }
          />
          <Route
            path="permissions"
            element={
              <RequirePermission anyOf={[PERMISSIONS.PERMISSION_READ]} fallback={<NoAccess />}>
                <PermissionsPage />
              </RequirePermission>
            }
          />
          <Route
            path="permission-matrix"
            element={
              <RequirePermission
                allOf={[PERMISSIONS.PERMISSION_READ, PERMISSIONS.ROLE_READ]}
                fallback={<NoAccess />}
              >
                <PermissionMatrixPage />
              </RequirePermission>
            }
          />
          <Route
            path="audit"
            element={
              <RequirePermission anyOf={[PERMISSIONS.AUDIT_READ]} fallback={<NoAccess />}>
                <AuditPage />
              </RequirePermission>
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<PublicLocaleProvider><NotFoundPage /></PublicLocaleProvider>} />
    </Routes>
  );
}
