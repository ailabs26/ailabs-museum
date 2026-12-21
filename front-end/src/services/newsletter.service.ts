import { http } from '@/core/api/http-client';

/** Ngôn ngữ email bản tin: chỉ có vi/en, khách chọn ngôn ngữ khác nhận bản tiếng Anh. */
export type NewsletterLocale = 'vi' | 'en';

export function newsletterLocaleOf(publicLocale: string): NewsletterLocale {
  return publicLocale === 'vi' ? 'vi' : 'en';
}

export interface SubscribeNewsletterInput {
  email: string;
  locale: NewsletterLocale;
  consent: boolean;
  /** Honeypot: ô ẩn, người thật luôn để trống. */
  website: string;
}

export interface NewsletterStats {
  activeSubscribers: number;
  pendingSubscribers: number;
  newExhibits: number;
  mailLive: boolean;
}

export interface DigestResult {
  exhibits: number;
  recipients: number;
  failed: number;
}

export const newsletterService = {
  subscribe(input: SubscribeNewsletterInput): Promise<{ status: 'pending_confirmation' }> {
    return http.post('/public/newsletter/subscribe', input);
  },
  confirm(token: string): Promise<{ status: 'confirmed' }> {
    return http.post('/public/newsletter/confirm', { token });
  },
  unsubscribe(token: string): Promise<{ status: 'unsubscribed' }> {
    return http.post('/public/newsletter/unsubscribe', { token });
  },
  stats(): Promise<NewsletterStats> {
    return http.get<NewsletterStats>('/newsletter/stats');
  },
  sendDigest(): Promise<DigestResult> {
    return http.post<DigestResult>('/newsletter/digest/send');
  },
};
