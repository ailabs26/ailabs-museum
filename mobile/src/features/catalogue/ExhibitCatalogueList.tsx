import { useMemo, type ReactElement } from 'react';
import { FlatList } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { ExhibitCatalogueCard } from './ExhibitCatalogueCard';
import { localizeExhibit } from './localizeContent';

export function ExhibitCatalogueList({ exhibits, onSelect, header, empty }: {
  exhibits?: readonly PublicRoomExhibitPayload[];
  onSelect: (exhibitId: string) => void;
  header?: ReactElement;
  empty?: ReactElement;
}) {
  const { locale } = useI18n();
  const ordered = useMemo(
    () => exhibits?.map((item) => localizeExhibit(item, locale)).sort((a, b) => {
      const order = a.displayOrder - b.displayOrder;
      return order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    }),
    [exhibits, locale],
  );

  return (
    <FlatList
      data={ordered}
      keyExtractor={(item) => item.id}
      initialNumToRender={4}
      contentContainerStyle={{ gap: 16, padding: 16 }}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      renderItem={({ item }) => <ExhibitCatalogueCard exhibit={item} onSelect={onSelect} />}
    />
  );
}
