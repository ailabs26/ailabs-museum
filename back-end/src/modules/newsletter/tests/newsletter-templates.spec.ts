import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildConfirmEmail, buildDigestEmail, escapeHtml, exhibitUrl } from '../services/newsletter-templates';

const ORIGIN = 'https://museum.example';

describe('newsletter templates', () => {
  it('escapeHtml vô hiệu hóa thẻ và thuộc tính', () => {
    assert.equal(escapeHtml(`<img src=x onerror="a('b')">&`), '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
  });

  it('mail xác nhận chứa link token, đúng ngôn ngữ', () => {
    const vi = buildConfirmEmail('a@b.vn', 'vi', ORIGIN, 'tok_123');
    assert.equal(vi.to, 'a@b.vn');
    assert.match(vi.subject, /Xác nhận/);
    assert.ok(vi.text.includes(`${ORIGIN}/newsletter/confirm?token=tok_123`));
    assert.ok(vi.html.includes(`${ORIGIN}/newsletter/confirm?token=tok_123`));
    assert.match(buildConfirmEmail('a@b.vn', 'en', ORIGIN, 't').subject, /Confirm/);
  });

  it('bản tin nhóm theo phòng, escape tên, có link + header hủy đăng ký riêng', () => {
    const mail = buildDigestEmail('a@b.vn', 'vi', ORIGIN, 'unsub_1', [
      { slug: 'lich-su', name: 'Lịch sử', exhibits: [{ id: 'e1', name: 'Trống <b>đồng</b>' }, { id: 'e2', name: 'Bình gốm' }] },
      { slug: 'nghe thuat', name: 'Nghệ thuật', exhibits: [{ id: 'e3', name: 'Tranh sơn mài' }] },
    ]);
    assert.match(mail.subject, /3 hiện vật mới/);
    assert.ok(mail.html.includes('Trống &lt;b&gt;đồng&lt;/b&gt;'));
    assert.ok(!mail.html.includes('<b>đồng</b>'));
    assert.ok(mail.html.includes(exhibitUrl(ORIGIN, 'nghe thuat', 'e3')));
    assert.ok(exhibitUrl(ORIGIN, 'nghe thuat', 'e3').includes('nghe%20thuat'));
    assert.equal(mail.headers?.['List-Unsubscribe'], `<${ORIGIN}/newsletter/unsubscribe?token=unsub_1>`);
    assert.ok(mail.text.includes(`${ORIGIN}/newsletter/unsubscribe?token=unsub_1`));
  });

  it('tiêu đề tiếng Anh số ít / số nhiều', () => {
    const one = buildDigestEmail('a@b.vn', 'en', ORIGIN, 'u', [{ slug: 's', name: 'Room', exhibits: [{ id: 'e', name: 'X' }] }]);
    assert.equal(one.subject, '1 new exhibit at Aura Museum');
  });
});
