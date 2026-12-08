import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ModelNormalization } from '@/features/scene3d/glbValidation';
import { useSelectionFeedback } from '@/hooks/useSelectionFeedback';
import {
  ArArtifactPlacementView,
  type ArArtifactPlacementViewProps,
} from './ArArtifactPlacementView';
import {
  arHotspotStoryReducer,
  resolveArHotspots,
  type ArHotspotStoryAction,
} from './arHotspots';
import { ArHotspotHudOverlay, ArHotspotSceneMarkers } from './ArHotspotOverlay';

export interface ArExhibitExperienceViewProps
  extends Omit<ArArtifactPlacementViewProps, 'renderPlacedSceneChildren' | 'renderPlacedOverlay'> {
  normalization?: ModelNormalization;
}

type UserArHotspotAction = Exclude<ArHotspotStoryAction, { type: 'RECONCILE' }>;

/**
 * Trải nghiệm AR hoàn chỉnh kết hợp đặt mặt phẳng + xoay/zoom (`MOB-E9-02`)
 * và lớp phủ điểm thuyết minh hotspot tương tác (`MOB-E9-03`).
 */
export function ArExhibitExperienceView({
  exhibit,
  normalization,
  onModelPrepared,
  ...rest
}: ArExhibitExperienceViewProps) {
  const [preparedNormalization, setPreparedNormalization] = useState<ModelNormalization | null>(null);
  useEffect(() => setPreparedNormalization(null), [exhibit.model]);
  const handleModelPrepared = useCallback((value: ModelNormalization) => {
    setPreparedNormalization(value);
    onModelPrepared?.(value);
  }, [onModelPrepared]);
  const hotspots = useMemo(
    () => resolveArHotspots(exhibit, preparedNormalization ?? normalization),
    [exhibit, normalization, preparedNormalization],
  );

  const [storyState, dispatchStory] = useReducer(arHotspotStoryReducer, { selectedId: null });
  const storyStateRef = useRef(storyState);
  storyStateRef.current = storyState;
  const hotspotsRef = useRef(hotspots);
  hotspotsRef.current = hotspots;

  useEffect(() => {
    dispatchStory({ type: 'RECONCILE', hotspots });
  }, [hotspots]);

  // Rung nhẹ fire-and-forget ngay tại thao tác chọn authored hotspot mới của người dùng (MOB-E7-05).
  // Bỏ qua đóng thẻ, chạm lại điểm đang mở, biên Trước/Tiếp, RECONCILE tự động và marker mặc định.
  const selectionFeedback = useSelectionFeedback();
  const handleUserStoryAction = useCallback(
    (action: UserArHotspotAction) => {
      const current = storyStateRef.current;
      const next = arHotspotStoryReducer(current, action);
      storyStateRef.current = next;
      dispatchStory(action);

      if (next.selectedId && next.selectedId !== current.selectedId) {
        const target = hotspotsRef.current.find((marker) => marker.id === next.selectedId);
        if (target && !target.isDefault) {
          selectionFeedback();
        }
      }
    },
    [selectionFeedback],
  );

  return (
    <ArArtifactPlacementView
      {...rest}
      exhibit={exhibit}
      onModelPrepared={handleModelPrepared}
      renderPlacedSceneChildren={({ viro, placement }) => (
        <ArHotspotSceneMarkers
          viro={viro}
          hotspots={hotspots}
          selectedHotspotId={storyState.selectedId}
          arScale={placement.scale}
          onSelectHotspot={(hotspotId) => handleUserStoryAction({ type: 'TOGGLE', hotspotId })}
        />
      )}
      renderPlacedOverlay={() => (
        <ArHotspotHudOverlay
          hotspots={hotspots}
          selectedHotspotId={storyState.selectedId}
          onSelect={(hotspotId) => handleUserStoryAction({ type: 'SELECT', hotspotId })}
          onPrev={() => handleUserStoryAction({ type: 'PREV', hotspots })}
          onNext={() => handleUserStoryAction({ type: 'NEXT', hotspots })}
          onClose={() => handleUserStoryAction({ type: 'CLOSE' })}
        />
      )}
    />
  );
}
