import type { GuidedTourStep } from './guidedTourTypes';
import { sortForTour, type TourOrderItem } from './tourOrder';

export interface GuidedTourRoomSource {
  id: string;
  slug: string;
  exhibits: readonly TourOrderItem[];
}

export function buildGuidedTourSteps(room: Pick<GuidedTourRoomSource, 'id' | 'exhibits'>): GuidedTourStep[] {
  return sortForTour(room.exhibits).map(({ id }) => ({ roomId: room.id, exhibitId: id }));
}
