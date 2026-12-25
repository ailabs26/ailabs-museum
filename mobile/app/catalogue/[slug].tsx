import { View } from 'react-native';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { RoomCatalogue } from '@/features/collection/RoomCatalogue';
import { CompareTray } from '@/features/compare/CompareTray';
import { parseRoomSlug } from '@/features/navigation/deepLinkParams';
import { LinkFeedback } from '@/features/navigation/LinkFeedback';
import { useVisitorLinkParams } from '@/features/navigation/useVisitorLinkParams';

export default function RoomCatalogueScreen() {
  const slug = parseRoomSlug(useVisitorLinkParams().slug);
  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <View style={{ flex: 1 }}>{slug ? <RoomCatalogue slug={slug} /> : <LinkFeedback kind="invalid" />}</View>
      <CompareTray />
    </CatalogueSurface>
  );
}
