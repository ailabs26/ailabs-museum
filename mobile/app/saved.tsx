import { useLocalSearchParams } from 'expo-router';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { SavedScreen } from '@/features/saved/SavedScreen';

/** Hiện vật đã lưu & lịch sử xem (Phase 6). `?tab=recent` mở thẳng tab lịch sử. */
export default function SavedRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <SavedScreen initialTab={tab === 'recent' ? 'recent' : 'saved'} />
    </CatalogueSurface>
  );
}
