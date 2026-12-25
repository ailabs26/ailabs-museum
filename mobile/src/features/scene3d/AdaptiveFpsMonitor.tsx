import { useEffect, useRef } from 'react';
import { addTail, useFrame } from '@react-three/fiber/native';
import { FpsMeter, type FpsSnapshot } from './fpsMeter';

/** Đo FPS khi Canvas vẽ theo yêu cầu: khoảng nghỉ giữa hai lượt vẽ không phải khung hình chậm. */
export function AdaptiveFpsMonitor({ onSample }: { onSample: (snapshot: FpsSnapshot) => void }) {
  const meterRef = useRef<FpsMeter>(new FpsMeter({ windowSize: 60, maxGapMs: 500 }));
  const elapsedRef = useRef(0);
  const restedRef = useRef(true);

  useEffect(() => addTail(() => { restedRef.current = true; }), []);

  useFrame((_state, deltaSec) => {
    // The first delta after the loop stops covers the idle time, not a rendered frame.
    if (restedRef.current) {
      restedRef.current = false;
      return;
    }
    const ms = deltaSec * 1000;
    if (!meterRef.current.recordDelta(ms)) return;
    elapsedRef.current += ms;
    if (elapsedRef.current >= 1000) {
      elapsedRef.current = 0;
      onSample(meterRef.current.getSnapshot());
    }
  });
  return null;
}
