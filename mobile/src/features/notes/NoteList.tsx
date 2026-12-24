import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { formatDate } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { confirmDeleteNote } from './NoteEditor';
import { deleteNote, type ExhibitNote } from './notesStore';

/** Các ghi chú đã viết; chạm để mở lại hiện vật. */
export function NoteList({ notes }: { notes: readonly ExhibitNote[] }) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  return (
    <View style={styles.list}>
      {notes.map((note) => (
        <View key={note.exhibitId} testID={`note-${note.exhibitId}`} style={[styles.row, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
          <Link href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId: note.exhibitId, slug: note.roomSlug } }} asChild>
            <Pressable accessibilityRole="link" accessibilityLabel={`${note.name}. ${note.text}`} style={styles.body}>
              <Text numberOfLines={1} style={[theme.type.title, styles.name, { color: theme.ink }]}>{note.name}</Text>
              <Text numberOfLines={3} style={[theme.type.body, styles.text, { color: theme.ink }]}>{note.text}</Text>
              <Text style={[theme.type.body, styles.date, { color: theme.muted }]}>{formatDate(note.updatedAt, locale)}</Text>
            </Pressable>
          </Link>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('ui.notes.delete', 'Xóa ghi chú')} · ${note.name}`}
            onPress={() => confirmDeleteNote(t, note.name, () => deleteNote(note.exhibitId))} style={styles.remove}>
            <VisitorIcon name="trash-outline" color={theme.muted} size={20} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  row: { flexDirection: 'row', borderWidth: 1, borderRadius: 4 },
  body: { flex: 1, gap: 4, padding: 14 },
  name: { fontSize: 17, lineHeight: 23 },
  text: { fontSize: 15, lineHeight: 22 },
  date: { fontSize: 12, lineHeight: 17 },
  remove: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
