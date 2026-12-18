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
];
