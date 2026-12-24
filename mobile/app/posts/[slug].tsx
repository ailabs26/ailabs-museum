import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { parsePostSlug } from '@/features/navigation/deepLinkParams';
import { useVisitorLinkParams } from '@/features/navigation/useVisitorLinkParams';
import { PostScreen } from '@/features/posts/PostScreen';

export default function PostRoute() {
  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <PostScreen slug={parsePostSlug(useVisitorLinkParams().slug)} />
    </CatalogueSurface>
  );
}
