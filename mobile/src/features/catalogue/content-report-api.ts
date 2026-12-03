import { http } from '@/core/api/http-client';

/** Danh mục báo cáo cố định — khớp enum `PublicReportCategory` của backend. */
export const REPORT_CATEGORIES = [
  { value: 'wrong_info' },
  { value: 'typo' },
  { value: 'inappropriate_content' },
  { value: 'other' },
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number]['value'];

export interface SubmitReportInput {
  exhibitId: string;
  category: ReportCategory;
  message: string;
  reportedRevisionId?: string;
}

/** Gửi báo cáo nội dung sai (MOB-E5-04) — endpoint public, rate-limited; token đính kèm nếu đã đăng nhập. */
export function submitContentReport(input: SubmitReportInput): Promise<unknown> {
  return http.post('/public/reports', {
    exhibitId: input.exhibitId,
    category: input.category,
    message: input.message.trim(),
    ...(input.reportedRevisionId ? { reportedRevisionId: input.reportedRevisionId } : {}),
  });
}
