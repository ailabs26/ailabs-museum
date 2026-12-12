import { useMemo, type ReactElement } from 'react';
import { FlatList, useWindowDimensions, type RefreshControlProps } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { ExhibitCatalogueCard } from './ExhibitCatalogueCard';
import type { CatalogueLayout } from './catalogueFilters';
import { localizeExhibit } from './localizeContent';

const PADDING = 16;
const GAP = 12;
/** Chữ phóng to từ mức này: lưới 2 cột quá chật, quay về danh sách một cột. */
const GRID_MAX_FONT_SCALE = 1.5;

/** Cột nội dung của `CatalogueSurface` rộng tối đa 600 → thẻ lưới không tràn trên tablet. */
const COLUMN_MAX_WIDTH = 600;

export function gridCardWidth(windowWidth: number): number {
  return Math.floor((Math.min(windowWidth, COLUMN_MAX_WIDTH) - PADDING * 2 - GAP) / 2);
}

export function ExhibitCatalogueList({
  exhibits, onSelect, header, empty, layout = 'list', refreshControl, isSaved, onToggleSave, presorted = false,
}: {
  exhibits?: readonly PublicRoomExhibitPayload[];
  onSelect: (exhibitId: string) => void;
  header?: ReactElement;
  empty?: ReactElement;
  layout?: CatalogueLayout;
  refreshControl?: ReactElement<RefreshControlProps>;
  isSaved?: (exhibitId: string) => boolean;
  onToggleSave?: (exhibit: PublicRoomExhibitPayload) => void;
  /** Dữ liệu đã bản địa hóa + sắp theo thứ tự trưng bày (ví dụ sau khi lọc) → không xử lý lại. */
  presorted?: boolean;
}) {
  const { locale } = useI18n();
  const { width, fontScale } = useWindowDimensions();
  const grid = layout === 'grid' && fontScale < GRID_MAX_FONT_SCALE;
  const cardWidth = gridCardWidth(width);
  const ordered = useMemo(
    () => presorted ? exhibits : exhibits?.map((item) => localizeExhibit(item, locale)).sort((a, b) => {
      const order = a.displayOrder - b.displayOrder;
      return order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    }),
    [exhibits, locale, presorted],
  );

  return (
    <FlatList
      key={grid ? 'grid' : 'list'}
      testID={`catalogue-list-${grid ? 'grid' : 'list'}`}
      data={ordered}
      keyExtractor={(item) => item.id}
      numColumns={grid ? 2 : 1}
      columnWrapperStyle={grid ? { gap: GAP } : undefined}
      initialNumToRender={grid ? 6 : 4}
      contentContainerStyle={{ gap: grid ? GAP : 16, padding: PADDING }}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      refreshControl={refreshControl}
      renderItem={({ item }) => (
        <ExhibitCatalogueCard
          exhibit={item}
          onSelect={onSelect}
          variant={grid ? 'grid' : 'list'}
          style={grid ? { width: cardWidth } : undefined}
          saved={isSaved?.(item.id)}
          onToggleSave={onToggleSave ? () => onToggleSave(item) : undefined}
        />
      )}
    />
  );
}
