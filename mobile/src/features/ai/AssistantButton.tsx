import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { FormField } from '@/components/ui/FormField';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { ApiException } from '@/core/api/api-error';
import { useI18n, type Translator } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { toAppHref } from '@/features/posts/postLinks';
import { aiApi, type AiAnswer, type AiScope } from './aiApi';

type Turn = { id: number; question: string; result?: AiAnswer; failure?: string };

function statusText(t: Translator, result: AiAnswer): string {
  if (result.status === 'answered' && result.answer) return result.answer;
  if (result.status === 'no_context') return t('ui.ai.no-context', 'Bảo tàng chưa có thông tin về điều này. Bạn thử hỏi về một hiện vật hoặc bài viết cụ thể nhé.');
  if (result.status === 'limited') return t('ui.ai.limited', 'Trợ lý đã trả lời rất nhiều câu hỏi hôm nay, vui lòng quay lại vào ngày mai.');
  if (result.status === 'disabled') return t('ui.ai.disabled', 'Trợ lý đang tạm nghỉ, vui lòng quay lại sau.');
  return t('ui.ai.error', 'Trợ lý đang gặp sự cố, vui lòng thử lại sau ít phút.');
}

/** Nút mở trợ lý bảo tàng; tự ẩn khi bảo tàng tắt trợ lý hoặc không hỏi được trạng thái. */
export function AssistantButton({ scope, compact = false }: { scope?: AiScope; compact?: boolean }) {
  const { t } = useI18n();
  const theme = useCatalogueTheme();
  const [open, setOpen] = useState(false);
  const status = useQuery({
    queryKey: ['ai', 'status'], queryFn: ({ signal }) => aiApi.status(signal), staleTime: 5 * 60_000, retry: false, meta: { persist: false },
  });
  if (!status.data?.enabled) return null;
  const label = t('ui.ai.launcher', 'Hỏi trợ lý');
  return (
    <>
      {compact ? (
        <Pressable testID="ask-assistant" accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={styles.icon}>
          <VisitorIcon name="chatbubble-ellipses-outline" color={theme.ink} size={22} />
        </Pressable>
      ) : (
        <EditorialButton testID="ask-assistant" variant="outline" iconLeft="chatbubble-ellipses-outline" label={label} onPress={() => setOpen(true)} />
      )}
      <BottomSheet testID="assistant" height="tall" visible={open} onClose={() => setOpen(false)} title={t('ui.ai.title', 'Trợ lý bảo tàng')}>
        <Conversation scope={scope} onLeave={() => setOpen(false)} />
      </BottomSheet>
    </>
  );
}

function Conversation({ scope, onLeave }: { scope?: AiScope; onLeave: () => void }) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const router = useRouter();
  const scroll = useRef<ScrollView>(null);
  const [text, setText] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const ask = useMutation({ networkMode: 'always', mutationFn: (question: string) => aiApi.ask(question, locale, scope) });

  const send = (value: string) => {
    const question = value.trim();
    if (question.length < 2 || ask.isPending) return;
    const id = turns.length;
    const settle = (patch: Partial<Turn>) => setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, ...patch } : turn)));
    setText('');
    setTurns((current) => [...current, { id, question }]);
    ask.mutate(question, {
      onSuccess: (result) => settle({ result }),
      onError: (error) => settle({
        failure: error instanceof ApiException && error.status === 429
          ? t('ui.ai.too-many', 'Bạn hỏi hơi nhanh, vui lòng đợi một phút rồi hỏi tiếp.')
          : t('ui.ai.failed', 'Chưa gửi được câu hỏi, vui lòng thử lại.'),
      }),
    });
  };
  const suggestions = scope
    ? [t('ui.ai.suggest-this', 'Kể cho tôi nghe về nội dung trang này'), t('ui.ai.suggest-why', 'Điều gì đặc biệt nhất ở đây?')]
    : [t('ui.ai.suggest-collection', 'Bảo tàng có những hiện vật nào nổi bật?'), t('ui.ai.suggest-posts', 'Có bài viết nào về gốm cổ không?')];

  return (
    <View style={styles.fill}>
      <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled" style={styles.fill} contentContainerStyle={styles.thread}>
        <Text style={[theme.type.body, styles.text, { color: theme.ink }]}>
          {t('ui.ai.intro', 'Xin chào! Hãy hỏi tôi về hiện vật, phòng trưng bày hay bài viết của bảo tàng.')}
        </Text>
        {turns.length === 0 ? suggestions.map((suggestion) => (
          <Pressable key={suggestion} accessibilityRole="button" accessibilityLabel={suggestion} onPress={() => send(suggestion)}
            style={[styles.suggestion, { borderColor: theme.controlBorder }]}>
            <Text style={[theme.type.medium, styles.small, { color: theme.ink }]}>{suggestion}</Text>
          </Pressable>
        )) : null}
        {turns.map((turn) => (
          <View key={turn.id} style={styles.turn}>
            <Text style={[theme.type.medium, styles.text, styles.question, { color: theme.onAction, backgroundColor: theme.action }]}>{turn.question}</Text>
            <View accessibilityLiveRegion="polite" style={[styles.answer, { borderLeftColor: theme.bronze }]}>
              {turn.result ? (
                <>
                  <Text selectable style={[theme.type.body, styles.text, { color: theme.ink }]}>{statusText(t, turn.result)}</Text>
                  {turn.result.status === 'answered' && turn.result.sources.length ? (
                    <View style={styles.sources}>
                      <Text style={[theme.type.label, styles.small, { color: theme.bronzeText }]}>{t('ui.ai.sources', 'Nguồn')}</Text>
                      {turn.result.sources.map((source, index) => {
                        const href = toAppHref(source.url);
                        return (
                          <Pressable key={`${source.type}:${source.id}`} accessibilityRole="link" accessibilityLabel={source.title} disabled={!href}
                            onPress={() => { if (href) { onLeave(); router.push(href); } }} style={styles.source}>
                            <Text style={[theme.type.medium, styles.small, { color: href ? theme.accent : theme.muted }]}>[{index + 1}] {source.title}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </>
              ) : turn.failure ? (
                <Text accessibilityRole="alert" style={[theme.type.body, styles.text, { color: theme.error }]}>{turn.failure}</Text>
              ) : (
                <View style={styles.waiting}>
                  <ActivityIndicator color={theme.bronze} />
                  <Text style={[theme.type.body, styles.text, { color: theme.muted }]}>{t('ui.ai.thinking', 'Đang tìm trong bộ sưu tập…')}</Text>
                </View>
              )}
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.composer, { borderTopColor: theme.hairline }]}>
        <FormField testID="assistant-input" label={t('ui.ai.label', 'Câu hỏi của bạn')} placeholder={t('ui.ai.placeholder', 'Hỏi về hiện vật, phòng trưng bày…')}
          value={text} onChangeText={setText} maxLength={500} returnKeyType="send" onSubmitEditing={() => send(text)} submitBehavior="submit" />
        <EditorialButton testID="assistant-send" iconLeft="send" disabled={text.trim().length < 2 || ask.isPending}
          label={t('ui.ai.send', 'Gửi câu hỏi')} onPress={() => send(text)} />
        <Text style={[theme.type.body, styles.note, { color: theme.muted }]}>
          {t('ui.ai.disclaimer', 'Câu trả lời do AI tạo từ nội dung của bảo tàng và có thể chưa chính xác. Đừng nhập thông tin cá nhân.')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1 },
  thread: { gap: 14, paddingHorizontal: 20, paddingBottom: 20 },
  text: { fontSize: 16, lineHeight: 25 },
  small: { fontSize: 14, lineHeight: 20 },
  suggestion: { minHeight: 48, justifyContent: 'center', borderWidth: 1, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 8 },
  turn: { gap: 10 },
  question: { alignSelf: 'flex-end', maxWidth: '88%', borderRadius: 4, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 10 },
  answer: { borderLeftWidth: 2, paddingLeft: 14, gap: 10 },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sources: { gap: 2 },
  source: { minHeight: 48, justifyContent: 'center' },
  composer: { gap: 10, borderTopWidth: 1, paddingHorizontal: 20, paddingTop: 12 },
  note: { fontSize: 12, lineHeight: 17 },
});
