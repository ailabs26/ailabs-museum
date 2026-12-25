import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { IconMessageCircleQuestion, IconSend2, IconSparkles, IconX } from '@tabler/icons-react';
import { Link, matchPath, useLocation } from 'react-router-dom';
import { ApiException } from '@/core/api/api-error';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { aiService, type AiSource, type AskAiInput, type AskAiResult } from '@/services/ai.service';
import classes from './AskAssistant.module.css';

const MAX_LENGTH = 500;

interface Turn {
  id: number;
  question: string;
  result?: AskAiResult;
  failed?: 'rate' | 'network';
}

/** Trang khách đang xem là hiện vật hay bài viết → gửi kèm để ưu tiên nội dung của trang đó. */
export function scopeOf(pathname: string): AskAiInput['scope'] {
  const exhibit = matchPath('/collection/:roomSlug/exhibits/:exhibitId', pathname);
  if (exhibit?.params.exhibitId) return { type: 'exhibit', id: exhibit.params.exhibitId };
  const post = matchPath('/posts/:slug', pathname);
  if (post?.params.slug) return { type: 'post', id: post.params.slug };
  return undefined;
}

/** Tách "[1]" trong câu trả lời thành link tới nguồn tương ứng; số không có nguồn giữ nguyên chữ. */
export function renderAnswer(text: string, sources: AiSource[], onNavigate: () => void): ReactNode[] {
  return text.split(/(\[\d{1,2}\])/g).map((part, index) => {
    const match = /^\[(\d{1,2})\]$/.exec(part);
    const source = match ? sources[Number(match[1]) - 1] : undefined;
    if (!source) return <span key={index}>{part}</span>;
    return (
      <Link key={index} to={source.url} className={classes.cite} onClick={onNavigate} title={source.title}>
        {match![1]}
      </Link>
    );
  });
}

/** Thời gian hiệu ứng thu khung (khớp `panelOut` trong CSS). */
const CLOSE_ANIMATION_MS = 240;

/**
 * Nút "Hỏi trợ lý" nổi ở trang khách + khung hỏi đáp. Chỉ hiện khi quản trị viên đã bật trợ lý.
 * Câu trả lời do AI tạo từ nội dung bảo tàng, luôn kèm nguồn để khách tự kiểm chứng.
 */
export function AskAssistant() {
  const { locale, t } = usePublicLocale();
  const location = useLocation();
  const id = useId();
  const [open, setOpen] = useState(false);
  // Đang chạy hiệu ứng thu khung về nút; hết hiệu ứng mới gỡ khung khỏi DOM.
  const [closing, setClosing] = useState(false);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const status = useQuery({ queryKey: ['public-ai-status'], meta: { public: true }, queryFn: aiService.status, staleTime: 5 * 60_000, retry: false });
  const scope = scopeOf(location.pathname);

  const ask = useMutation({
    mutationFn: ({ input }: { turnId: number; input: AskAiInput }) => aiService.ask(input),
    onSuccess: (result, { turnId }) => {
      setTurns((list) => list.map((turn) => (turn.id === turnId ? { ...turn, result } : turn)));
    },
    onError: (error, { turnId }) => {
      const failed = error instanceof ApiException && error.status === 429 ? 'rate' : 'network';
      setTurns((list) => list.map((turn) => (turn.id === turnId ? { ...turn, failed } : turn)));
    },
  });
  const nextTurnId = useRef(1);

  // Mở: focus ô nhập + Esc đóng khung (kể cả khi focus đã rời khung, vd nút Gửi vừa bị khóa).
  // Đóng: trả focus về nút mở — chạy sau render vì lúc đóng nút vẫn đang `hidden`.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open) {
      if (wasOpen.current) launcherRef.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    inputRef.current?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setClosing(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => {
      setClosing(false);
      setOpen(false);
    }, CLOSE_ANIMATION_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [turns]);

  if (!status.data?.enabled) return null;

  const close = () => setClosing(true);

  const submit = (question: string) => {
    const clean = question.replace(/\s+/g, ' ').trim();
    if (clean.length < 2 || ask.isPending) return;
    setDraft('');
    const turnId = nextTurnId.current++;
    setTurns((list) => [...list, { id: turnId, question: clean }]);
    ask.mutate({ turnId, input: { question: clean, locale, scope } });
    inputRef.current?.focus();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submit(draft);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(draft);
    }
  };

  const messageOf = (turn: Turn): string | null => {
    if (turn.failed === 'rate') return t('ui.ai.too-many', 'Bạn hỏi hơi nhanh, vui lòng đợi một phút rồi hỏi tiếp.');
    if (turn.failed === 'network') return t('ui.ai.failed', 'Chưa gửi được câu hỏi, vui lòng thử lại.');
    switch (turn.result?.status) {
      case 'no_context': return t('ui.ai.no-context', 'Bảo tàng chưa có thông tin về điều này. Bạn thử hỏi về một hiện vật hoặc bài viết cụ thể nhé.');
      case 'limited': return t('ui.ai.limited', 'Trợ lý đã trả lời rất nhiều câu hỏi hôm nay, vui lòng quay lại vào ngày mai.');
      case 'disabled': return t('ui.ai.disabled', 'Trợ lý đang tạm nghỉ, vui lòng quay lại sau.');
      case 'error': return t('ui.ai.error', 'Trợ lý đang gặp sự cố, vui lòng thử lại sau ít phút.');
      default: return null;
    }
  };

  const suggestions = scope
    ? [t('ui.ai.suggest-this', 'Kể cho tôi nghe về nội dung trang này'), t('ui.ai.suggest-why', 'Điều gì đặc biệt nhất ở đây?')]
    : [t('ui.ai.suggest-collection', 'Bảo tàng có những hiện vật nào nổi bật?'), t('ui.ai.suggest-posts', 'Có bài viết nào về gốm cổ không?')];

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        className={classes.launcher}
        data-ai-launcher
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => (open ? close() : setOpen(true))}
        hidden={open}
      >
        <IconSparkles size={18} aria-hidden="true" />
        <span>{t('ui.ai.launcher', 'Hỏi trợ lý')}</span>
      </button>

      {open && (
        <section
          id={`${id}-panel`}
          className={classes.panel}
          data-closing={closing || undefined}
          role="dialog"
          aria-labelledby={`${id}-title`}
        >
          <header className={classes.header}>
            <IconMessageCircleQuestion size={20} aria-hidden="true" />
            <h2 id={`${id}-title`} className={classes.title}>{t('ui.ai.title', 'Trợ lý bảo tàng')}</h2>
            <button type="button" className={classes.close} onClick={close} aria-label={t('ui.ai.close', 'Đóng trợ lý')}>
              <IconX size={18} aria-hidden="true" />
            </button>
          </header>

          <div ref={logRef} className={classes.log} aria-live="polite" aria-busy={ask.isPending}>
            {turns.length === 0 && (
              <div className={classes.intro}>
                <p>{t('ui.ai.intro', 'Xin chào! Hãy hỏi tôi về hiện vật, phòng trưng bày hay bài viết của bảo tàng.')}</p>
                <div className={classes.suggestions}>
                  {suggestions.map((text) => (
                    <button key={text} type="button" className={classes.suggestion} onClick={() => submit(text)}>{text}</button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((turn) => {
              const message = messageOf(turn);
              const answer = turn.result?.status === 'answered' ? turn.result : null;
              return (
                <div key={turn.id} className={classes.turn}>
                  <p className={classes.question}>{turn.question}</p>
                  {!turn.result && !turn.failed ? (
                    <p className={classes.thinking} role="status">{t('ui.ai.thinking', 'Đang tìm trong bộ sưu tập…')}</p>
                  ) : answer?.answer ? (
                    <div className={classes.answer}>
                      <p className={classes.answerText}>{renderAnswer(answer.answer, answer.sources, close)}</p>
                      {answer.sources.length > 0 && (
                        <div className={classes.sources}>
                          <span className={classes.sourcesLabel}>{t('ui.ai.sources', 'Nguồn')}</span>
                          <ol>
                            {answer.sources.map((source) => (
                              <li key={`${source.type}:${source.id}`}>
                                <Link to={source.url} onClick={close}>{source.title}</Link>
                                <span className={classes.sourceType}>
                                  {source.type === 'exhibit' ? t('ui.ai.source-exhibit', 'Hiện vật') : t('ui.ai.source-post', 'Bài viết')}
                                </span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className={classes.notice}>{message}</p>
                  )}
                </div>
              );
            })}
          </div>

          <form className={classes.form} onSubmit={handleSubmit}>
            {scope && <p className={classes.scope}>{t('ui.ai.scope', 'Ưu tiên nội dung trang bạn đang xem')}</p>}
            <label htmlFor={`${id}-input`} className={classes.srOnly}>{t('ui.ai.label', 'Câu hỏi của bạn')}</label>
            <div className={classes.row}>
              <textarea
                ref={inputRef}
                id={`${id}-input`}
                className={classes.input}
                rows={2}
                maxLength={MAX_LENGTH}
                value={draft}
                placeholder={t('ui.ai.placeholder', 'Hỏi về hiện vật, phòng trưng bày…')}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
              />
              <button type="submit" className={classes.send} disabled={ask.isPending || draft.trim().length < 2}
                aria-label={t('ui.ai.send', 'Gửi câu hỏi')}>
                <IconSend2 size={18} aria-hidden="true" />
              </button>
            </div>
            <p className={classes.disclaimer}>
              {t('ui.ai.disclaimer', 'Câu trả lời do AI tạo từ nội dung của bảo tàng và có thể chưa chính xác. Đừng nhập thông tin cá nhân.')}{' '}
              <Link to="/privacy" onClick={close}>{t('ui.privacy.title', 'Chính sách riêng tư')}</Link>
            </p>
          </form>
        </section>
      )}
    </>
  );
}
