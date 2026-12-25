import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { FormField } from '@/components/ui/FormField';
import { useT, type Translator } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { ExhibitRef } from '@/features/saved/savedStore';
import { deleteNote, NOTE_MAX_LENGTH, notesStore, saveNote } from './notesStore';

const AUTOSAVE_MS = 500;

/** Hỏi lại trước khi xóa vì ghi chú không khôi phục được. */
export function confirmDeleteNote(t: Translator, name: string, onDelete: () => void) {
  if (Platform.OS === 'web') { onDelete(); return; }
  Alert.alert(t('ui.notes.delete', 'Xóa ghi chú'), name, [
    { text: t('ui.common.cancel', 'Hủy'), style: 'cancel' },
    { text: t('ui.notes.delete', 'Xóa ghi chú'), style: 'destructive', onPress: onDelete },
  ]);
}

/** Ghi chú riêng cho một hiện vật, tự lưu khi ngừng gõ. */
export function NoteEditor({ exhibit }: { exhibit: Pick<ExhibitRef, 'exhibitId' | 'roomSlug' | 'name'> }) {
  const t = useT();
  const theme = useCatalogueTheme();
  const { value: notes, status, ready } = notesStore.useStore();
  // Chờ đọc xong để không ghi đè ghi chú cũ bằng ô trống.
  if (!ready) {
    return status === 'error' ? (
      <View style={styles.section}>
        <Text accessibilityRole="alert" style={[theme.type.body, { color: theme.error }]}>{t('ui.exhibit.load-error', 'Không tải được nội dung')}</Text>
        <EditorialButton testID="note-load-retry" size="compact" variant="outline" iconLeft="refresh"
          label={t('ui.common.retry', 'Thử lại')} onPress={() => void notesStore.retry()} />
      </View>
    ) : null;
  }
  return <Editor key={exhibit.exhibitId} exhibit={exhibit} status={status}
    initial={notes.find((note) => note.exhibitId === exhibit.exhibitId)?.text ?? ''} />;
}

function Editor({ exhibit, initial, status }: {
  exhibit: Pick<ExhibitRef, 'exhibitId' | 'roomSlug' | 'name'>; initial: string; status: string;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const [text, setText] = useState(initial);
  const [full, setFull] = useState(false);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const target = useRef(exhibit);
  target.current = exhibit;

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (pending.current === null) return;
    setFull(!saveNote(target.current, pending.current));
    pending.current = null;
  }, []);
  // Rời màn giữa lúc đang gõ vẫn giữ nội dung.
  useEffect(() => () => {
    clearTimeout(timer.current);
    if (pending.current !== null) saveNote(target.current, pending.current);
  }, []);

  // Ghi chú có thể vừa được sửa ở màn khác đang mở chồng; chữ đang gõ dở thì được giữ.
  useEffect(() => {
    if (pending.current === null) setText(initial);
  }, [initial]);

  const change = (next: string) => {
    setText(next);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_MS);
  };

  return (
    <View testID="note-editor" style={styles.section}>
      <Text accessibilityRole="header" style={[theme.type.heading, styles.title, { color: theme.ink }]}>{t('ui.notes.label', 'Ghi chú của bạn')}</Text>
      <FormField testID="note-input" label={t('ui.mobile.notes.description', 'Chỉ lưu trên máy này, không gửi cho bảo tàng.')} value={text}
        onChangeText={change} onBlur={flush} multiline maxLength={NOTE_MAX_LENGTH}
        error={full ? t('ui.notes.full', 'Đã đủ 100 ghi chú. Hãy xóa một ghi chú ở hiện vật khác trước khi tạo mới.') : null} />
      <View style={styles.footer}>
        <Text accessibilityLiveRegion="polite" style={[theme.type.body, styles.status, { color: status === 'error' ? theme.error : theme.muted }]}>
          {status === 'error'
            ? t('ui.mobile.notes.not-saved', 'Ghi chú chưa được lưu trên máy.')
            : t('ui.notes.counter', '{count}/2000 ký tự · Tự động lưu khi nhập.', { count: text.length })}
        </Text>
        {status === 'error' ? (
          <EditorialButton size="compact" variant="outline" label={t('ui.notes.retry-save', 'Thử lưu lại ghi chú')} onPress={() => void notesStore.retry()} />
        ) : text ? (
          <EditorialButton testID="note-delete" size="compact" variant="ghost" iconLeft="trash-outline" label={t('ui.notes.delete', 'Xóa ghi chú')}
            onPress={() => confirmDeleteNote(t, exhibit.name, () => {
              clearTimeout(timer.current);
              pending.current = null;
              setText('');
              setFull(false);
              deleteNote(exhibit.exhibitId);
            })} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { fontSize: 24, lineHeight: 30 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 48 },
  status: { fontSize: 13, lineHeight: 19, flexShrink: 1 },
});
