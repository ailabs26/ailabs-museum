import { Link } from 'react-router-dom';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { usePageTitle } from '@/hooks/usePageTitle';
import classes from './PrivacyPage.module.css';

const REQUEST_URL = 'https://github.com/ailabs26/ailabs-museum/issues/new';

/**
 * Chính sách riêng tư. Mỗi câu mô tả đúng dữ liệu hệ thống đang lưu: đổi dữ liệu thu thập, thời gian giữ hoặc bên
 * nhận dữ liệu thì sửa trang này (bảng đối chiếu ở docs/deployment/security-guide.md).
 */
export function PrivacyPage() {
  const { t } = usePublicLocale();
  const title = t('ui.privacy.title', 'Chính sách riêng tư');
  usePageTitle(title);

  return (
    <article className={classes.page}>
      <h1>{title}</h1>
      <p className={classes.updated}>{t('ui.privacy.updated', 'Cập nhật ngày 25/12/2026')}</p>
      <p>{t('ui.privacy.intro', 'Trang này cho biết Aura Museum thu thập dữ liệu gì, dùng để làm gì và bạn yêu cầu xóa bằng cách nào. Nội dung áp dụng cho trang web và ứng dụng di động.')}</p>
      <p>{t('ui.privacy.about', 'Aura Museum là dự án học tập và nghiên cứu của nhóm ailabs26, không hoạt động thương mại. Bạn tham quan mà không cần tài khoản. Chúng tôi không bán dữ liệu và không dùng công cụ theo dõi quảng cáo.')}</p>

      <h2>{t('ui.privacy.collect-title', 'Dữ liệu bạn gửi cho chúng tôi')}</h2>
      <dl>
        <dt>{t('ui.privacy.newsletter-title', 'Đăng ký bản tin')}</dt>
        <dd>{t('ui.privacy.newsletter', 'Email, ngôn ngữ và thời điểm bạn đồng ý. Email chỉ dùng để gửi bản tin. Đăng ký chưa xác nhận bị xóa sau 7 ngày; khi bạn hủy đăng ký, email được xóa khỏi danh sách.')}</dd>
        <dt>{t('ui.privacy.comments-title', 'Bình luận bài viết')}</dt>
        <dd>{t('ui.privacy.comments', 'Tên hiển thị và nội dung bạn viết. Bình luận được duyệt sẽ hiện công khai dưới bài viết và được giữ cho tới khi bảo tàng xóa hoặc bạn yêu cầu xóa.')}</dd>
        <dt>{t('ui.privacy.likes-title', 'Thả tim')}</dt>
        <dd>{t('ui.privacy.likes', 'Trình duyệt tạo một mã thiết bị ngẫu nhiên. Máy chủ chỉ lưu bản băm của mã này để mỗi thiết bị thả tim một lần và để hạn chế bình luận rác. Mã không cho biết bạn là ai.')}</dd>
        <dt>{t('ui.privacy.ai-title', 'Hỏi trợ lý AI')}</dt>
        <dd>{t('ui.privacy.ai', 'Câu hỏi, câu trả lời, ngôn ngữ và hiện vật hoặc bài viết bạn đang xem. Dữ liệu này được giữ mặc định 365 ngày, không kèm địa chỉ IP hay mã thiết bị. Câu hỏi được gửi tới Google và nhà cung cấp mô hình AI để tạo câu trả lời, vì vậy đừng nhập thông tin cá nhân.')}</dd>
        <dt>{t('ui.privacy.report-title', 'Báo cáo nội dung')}</dt>
        <dd>{t('ui.privacy.report', 'Danh mục và nội dung báo cáo, gắn với hiện vật liên quan, để chúng tôi kiểm tra và sửa. Form không hỏi tên hay email.')}</dd>
      </dl>

      <h2>{t('ui.privacy.technical-title', 'Dữ liệu kỹ thuật')}</h2>
      <p>{t('ui.privacy.technical', 'Máy chủ dùng địa chỉ IP trong bộ nhớ để chặn việc gửi quá nhiều yêu cầu và không ghi IP của khách vào nhật ký truy cập.')}</p>
      <p>{t('ui.privacy.technical-admin', 'Riêng khu vực quản trị lưu địa chỉ IP và loại trình duyệt của các lần đăng nhập và thao tác quản trị để bảo mật.')}</p>

      <h2>{t('ui.privacy.device-title', 'Dữ liệu lưu trên thiết bị của bạn')}</h2>
      <p>{t('ui.privacy.device', 'Ngôn ngữ, giao diện, tùy chọn đọc, hiện vật đã lưu, hiện vật xem gần đây, ghi chú và mã thiết bị ngẫu nhiên nằm trong trình duyệt hoặc ứng dụng của bạn. Ghi chú không được gửi lên máy chủ. Xóa dữ liệu của trang web hoặc ứng dụng sẽ xóa hết các mục này.')}</p>
      <p>{t('ui.privacy.cookies', 'Khách tham quan không bị đặt cookie. Cookie đăng nhập chỉ dùng cho khu vực quản trị.')}</p>

      <h2>{t('ui.privacy.app-title', 'Ứng dụng di động')}</h2>
      <p>{t('ui.privacy.app-camera', 'Camera chỉ dùng để quét mã QR và xem hiện vật bằng AR. Hình ảnh từ camera không được gửi lên máy chủ. Ứng dụng không dùng micro.')}</p>
      <p>{t('ui.privacy.app-crash', 'Một số bản phát hành có thể gửi báo cáo lỗi kỹ thuật tới Sentry, đã lược bỏ email và thông tin tài khoản.')}</p>

      <h2>{t('ui.privacy.sharing-title', 'Bên thứ ba xử lý dữ liệu')}</h2>
      <ul>
        <li>{t('ui.privacy.sharing-hosting', 'Supabase lưu cơ sở dữ liệu và tệp của bảo tàng; dịch vụ gửi email chuyển bản tin tới bạn.')}</li>
        <li>{t('ui.privacy.sharing-ai', 'Google và nhà cung cấp mô hình AI nhận câu hỏi khi bạn dùng trợ lý.')}</li>
        <li>{t('ui.privacy.sharing-youtube', 'YouTube nhận yêu cầu từ trình duyệt khi bạn mở bài viết có video nhúng.')}</li>
      </ul>

      <h2>{t('ui.privacy.rights-title', 'Quyền của bạn')}</h2>
      <p>{t('ui.privacy.rights-newsletter', 'Mỗi email bản tin đều có link hủy đăng ký.')}</p>
      <p>{t('ui.privacy.rights-request', 'Để xem, sửa hoặc xóa dữ liệu khác, hãy gửi yêu cầu cho nhóm ailabs26 và nêu trang cùng thời điểm bạn gửi nội dung.')}</p>
      <p><a href={REQUEST_URL} target="_blank" rel="noreferrer">{t('ui.privacy.contact', 'Gửi yêu cầu trên GitHub')}</a>. {t('ui.privacy.contact-note', 'Yêu cầu trên GitHub hiển thị công khai, vì vậy đừng ghi email hay thông tin riêng tư.')}</p>
      <p>{t('ui.privacy.rights-backup', 'Dữ liệu đã xóa có thể còn trong bản sao lưu cũ cho tới khi bản sao lưu đó hết hạn.')}</p>

      <p><Link to="/">{t('ui.nav.home', 'Trang chủ')}</Link></p>
    </article>
  );
}
