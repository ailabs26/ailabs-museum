import { useLocalSearchParams } from 'expo-router';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { SavedScreen } from '@/features/saved/SavedScreen';

/**
 * Tab "Của tôi": hiện vật đã lưu, lịch sử xem, ghi chú và lối vào Cài đặt. `?tab=recent` mở thẳng tab lịch sử.
 * Tab luôn được giữ mounted nên `key` buộc làm mới khi một link mới yêu cầu tab khác.
 */
export default function SavedRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialTab = tab === 'recent' || tab === 'notes' ? tab : 'saved';
  return (
    <CatalogueSurface edges={['top', 'left', 'right']}>
      <SavedScreen key={initialTab} initialTab={initialTab} />
    </CatalogueSurface>
  );
}
