import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { CompareScreen } from '@/features/compare/CompareScreen';

export default function CompareRoute() {
  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <CompareScreen />
    </CatalogueSurface>
  );
}
