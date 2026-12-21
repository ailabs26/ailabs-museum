import type { MailMessage } from './mail.service';
import type { NewsletterLocale } from '../entities/newsletter-subscriber.entity';

/** Hiện vật mới trong bản tin, đã chọn tên theo ngôn ngữ người nhận. */
export interface DigestExhibit {
  id: string;
  name: string;
}

/** Một phòng (bộ sưu tập) cùng các hiện vật mới của nó. */
export interface DigestRoom {
  slug: string;
  name: string;
  exhibits: DigestExhibit[];
}

const COPY = {
  vi: {
    confirmSubject: 'Xác nhận đăng ký nhận tin Aura Museum',
    confirmIntro: 'Bạn (hoặc ai đó) vừa đăng ký nhận tin về hiện vật mới của Aura Museum bằng email này.',
    confirmAction: 'Xác nhận đăng ký',
    confirmIgnore: 'Nếu không phải bạn, hãy bỏ qua email này — chúng tôi sẽ không gửi gì thêm. Link hết hạn sau 48 giờ.',
    digestSubject: (count: number) => `Aura Museum có ${count} hiện vật mới`,
    digestIntro: 'Bộ sưu tập vừa có thêm những hiện vật mới, mời bạn ghé xem:',
    viewExhibit: 'Xem hiện vật',
    footer: 'Bạn nhận email này vì đã đăng ký nhận tin tại Aura Museum.',
    unsubscribe: 'Hủy đăng ký',
  },
  en: {
    confirmSubject: 'Confirm your Aura Museum newsletter subscription',
    confirmIntro: 'You (or someone else) just subscribed this email to Aura Museum updates about new exhibits.',
    confirmAction: 'Confirm subscription',
    confirmIgnore: "If this wasn't you, just ignore this email — we won't send anything else. The link expires in 48 hours.",
    digestSubject: (count: number) => `${count} new exhibit${count === 1 ? '' : 's'} at Aura Museum`,
    digestIntro: 'New exhibits have just joined the collection:',
    viewExhibit: 'View exhibit',
    footer: 'You are receiving this email because you subscribed to Aura Museum updates.',
    unsubscribe: 'Unsubscribe',
  },
} as const;

/** Escape để tên hiện vật do biên tập viên nhập không chèn được HTML vào email. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

export function confirmUrl(origin: string, token: string): string {
  return `${origin}/newsletter/confirm?token=${encodeURIComponent(token)}`;
}

export function unsubscribeUrl(origin: string, token: string): string {
  return `${origin}/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function exhibitUrl(origin: string, roomSlug: string, exhibitId: string): string {
  return `${origin}/collection/${encodeURIComponent(roomSlug)}/exhibits/${encodeURIComponent(exhibitId)}`;
}

function layout(body: string, footer: string): string {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f1ec;font-family:Arial,Helvetica,sans-serif;color:#2b2520">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
<p style="margin:0 0 20px;font-size:20px;font-weight:bold">Aura Museum</p>
${body}
<hr style="border:none;border-top:1px solid #e6e0d8;margin:28px 0 16px">
<p style="margin:0;font-size:12px;color:#7a7068">${footer}</p>
</div></body></html>`;
}

function button(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;background:#2b2520;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">${escapeHtml(label)}</a>`;
}

/** Email xác nhận (double opt-in). */
export function buildConfirmEmail(to: string, locale: NewsletterLocale, origin: string, token: string): MailMessage {
  const copy = COPY[locale];
  const link = confirmUrl(origin, token);
  const html = layout(
    `<p style="margin:0 0 20px;line-height:1.5">${escapeHtml(copy.confirmIntro)}</p>
<p style="margin:0 0 20px">${button(link, copy.confirmAction)}</p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#7a7068">${escapeHtml(copy.confirmIgnore)}</p>`,
    escapeHtml(copy.footer),
  );
  const text = `${copy.confirmIntro}\n\n${copy.confirmAction}: ${link}\n\n${copy.confirmIgnore}`;
  return { to, subject: copy.confirmSubject, html, text };
}

/** Bản tin hiện vật mới, nhóm theo phòng; mỗi mail có link + header hủy đăng ký riêng của người nhận. */
export function buildDigestEmail(
  to: string,
  locale: NewsletterLocale,
  origin: string,
  unsubscribeToken: string,
  rooms: DigestRoom[],
): MailMessage {
  const copy = COPY[locale];
  const count = rooms.reduce((sum, room) => sum + room.exhibits.length, 0);
  const unsubscribe = unsubscribeUrl(origin, unsubscribeToken);

  const htmlRooms = rooms
    .map((room) => {
      const items = room.exhibits
        .map((exhibit) => {
          const href = escapeHtml(exhibitUrl(origin, room.slug, exhibit.id));
          return `<li style="margin:0 0 8px"><a href="${href}" style="color:#8a5a2b">${escapeHtml(exhibit.name)}</a></li>`;
        })
        .join('');
      return `<p style="margin:20px 0 8px;font-weight:bold">${escapeHtml(room.name)}</p><ul style="margin:0;padding-left:20px">${items}</ul>`;
    })
    .join('');
  const html = layout(
    `<p style="margin:0;line-height:1.5">${escapeHtml(copy.digestIntro)}</p>${htmlRooms}`,
    `${escapeHtml(copy.footer)} <a href="${escapeHtml(unsubscribe)}" style="color:#7a7068">${escapeHtml(copy.unsubscribe)}</a>`,
  );

  const textRooms = rooms
    .map((room) => `${room.name}\n${room.exhibits.map((e) => `- ${e.name}: ${exhibitUrl(origin, room.slug, e.id)}`).join('\n')}`)
    .join('\n\n');
  const text = `${copy.digestIntro}\n\n${textRooms}\n\n${copy.footer}\n${copy.unsubscribe}: ${unsubscribe}`;

  return {
    to,
    subject: copy.digestSubject(count),
    html,
    text,
    headers: { 'List-Unsubscribe': `<${unsubscribe}>` },
  };
}
