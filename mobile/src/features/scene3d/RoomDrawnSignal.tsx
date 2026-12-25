import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber/native';

/** Báo khi phòng đã vẽ xong khung đầu: lần `useFrame` thứ hai chỉ chạy sau khi lượt biên dịch shader đầu kết thúc. */
export function RoomDrawnSignal({ onChange }: { onChange: (drawn: boolean) => void }) {
  const invalidate = useThree(state => state.invalidate);
  const frames = useRef(0);
  useEffect(() => {
    invalidate();
    return () => onChange(false);
  }, [invalidate, onChange]);
  useFrame(() => {
    if (frames.current >= 2) return;
    frames.current += 1;
    if (frames.current === 2) onChange(true);
    else invalidate();
  });
  return null;
}
