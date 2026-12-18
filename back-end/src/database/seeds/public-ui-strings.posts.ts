/** Chuỗi giao diện trang Bài viết (blog) và nút ngắn của "Đã xem gần đây". Bản dịch là bản nháp, Admin sửa ở /admin/translations. */
import type { PublicUiString } from './public-ui-strings';

export const POSTS_UI_STRINGS: PublicUiString[] = [
  {
    namespace: "ui.nav.posts",
    context: "Menu chính và chân trang",
    values: {
      vi: "Bài viết",
      en: "Articles",
      fr: "Articles",
      zh: "文章",
      ko: "아티클",
      ja: "記事",
    },
  },
  {
    namespace: "ui.posts.title",
    context: "Tiêu đề trang Bài viết",
    values: {
      vi: "Bài viết",
      en: "Articles",
      fr: "Articles",
      zh: "文章",
      ko: "아티클",
      ja: "記事",
    },
  },
  {
    namespace: "ui.posts.intro",
    context: "Trang Bài viết (danh sách)",
    values: {
      vi: "Câu chuyện phía sau hiện vật, ghi chép từ các phòng trưng bày và tin tức của bảo tàng.",
      en: "Stories behind the exhibits, notes from our galleries and news from the museum.",
      fr: "Les histoires derrière les objets, des notes de nos salles et les actualités du musée.",
      zh: "展品背后的故事、展厅随笔与博物馆资讯。",
      ko: "전시품에 얽힌 이야기, 전시실 기록, 그리고 박물관 소식.",
      ja: "展示品の背景にある物語、展示室からの記録、博物館のお知らせ。",
    },
  },
  {
    namespace: "ui.posts.reading-minutes",
    context: "Thời gian đọc ước tính",
    values: {
      vi: "{n} phút đọc",
      en: "{n} min read",
      fr: "{n} min de lecture",
      zh: "阅读约 {n} 分钟",
      ko: "{n}분 읽기",
      ja: "{n}分で読めます",
    },
  },
  {
    namespace: "ui.posts.likes",
    context: "Nhãn số lượt tim",
    values: {
      vi: "Lượt tim",
      en: "Likes",
      fr: "J’aime",
      zh: "点赞数",
      ko: "좋아요",
      ja: "いいね数",
    },
  },
  {
    namespace: "ui.posts.comments",
    context: "Nhãn/tiêu đề phần bình luận",
    values: {
      vi: "Bình luận",
      en: "Comments",
      fr: "Commentaires",
      zh: "评论",
      ko: "댓글",
      ja: "コメント",
    },
  },
  {
    namespace: "ui.posts.error",
    context: "Trang Bài viết (danh sách)",
    values: {
      vi: "Chưa tải được bài viết. Hãy thử lại sau.",
      en: "Articles could not be loaded. Please try again later.",
      fr: "Impossible de charger les articles. Réessayez plus tard.",
      zh: "无法加载文章，请稍后再试。",
      ko: "아티클을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      ja: "記事を読み込めませんでした。しばらくしてから再度お試しください。",
    },
  },
  {
    namespace: "ui.posts.empty",
    context: "Trang Bài viết (danh sách)",
    values: {
      vi: "Chưa có bài viết nào. Hãy quay lại sau nhé.",
      en: "No articles yet. Please check back soon.",
      fr: "Aucun article pour le moment. Revenez bientôt.",
      zh: "暂无文章，敬请期待。",
      ko: "아직 아티클이 없습니다. 곧 다시 방문해 주세요.",
      ja: "まだ記事はありません。また後でご覧ください。",
    },
  },
  {
    namespace: "ui.posts.pages",
    context: "Trang Bài viết (danh sách)",
    values: {
      vi: "Trang bài viết",
      en: "Article pages",
      fr: "Pages d’articles",
      zh: "文章分页",
      ko: "아티클 페이지",
      ja: "記事のページ",
    },
  },
  {
    namespace: "ui.posts.newer",
    context: "Trang Bài viết (danh sách)",
    values: {
      vi: "← Mới hơn",
      en: "← Newer",
      fr: "← Plus récents",
      zh: "← 较新",
      ko: "← 최신 글",
      ja: "← 新しい記事",
    },
  },
  {
    namespace: "ui.posts.older",
    context: "Trang Bài viết (danh sách)",
    values: {
      vi: "Cũ hơn →",
      en: "Older →",
      fr: "Plus anciens →",
      zh: "较早 →",
      ko: "이전 글 →",
      ja: "古い記事 →",
    },
  },
];
