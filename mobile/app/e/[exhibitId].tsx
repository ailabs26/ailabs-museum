import { Redirect, useLocalSearchParams } from 'expo-router';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { parseExhibitId } from '@/features/navigation/deepLinkParams';
import { LinkFeedback } from '@/features/navigation/LinkFeedback';

export default function ExhibitAliasScreen() {
  const exhibitId = parseExhibitId(useLocalSearchParams().exhibitId);
  if (exhibitId) {
    return <Redirect href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId } }} />;
  }

  return (
    <CatalogueSurface>
      <LinkFeedback kind="invalid" />
    </CatalogueSurface>
  );
}
