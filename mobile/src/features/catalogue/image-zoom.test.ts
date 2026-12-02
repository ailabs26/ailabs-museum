import {
  clampPan,
  clampZoom,
  DOUBLE_TAP_ZOOM,
  formatZoomPercent,
  MAX_ZOOM,
  MIN_ZOOM,
  pinchScale,
  stepZoom,
  toggleZoom,
  touchDistance,
} from './image-zoom';

describe('image zoom math', () => {
  it('giới hạn tỷ lệ trong [MIN_ZOOM, MAX_ZOOM] và chặn giá trị không hữu hạn', () => {
    expect(clampZoom(0.2)).toBe(MIN_ZOOM);
    expect(clampZoom(10)).toBe(MAX_ZOOM);
    expect(clampZoom(2)).toBe(2);
    expect(clampZoom(NaN)).toBe(MIN_ZOOM);
  });

  it('tính tỷ lệ pinch theo khoảng cách hai ngón', () => {
    expect(touchDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(pinchScale(1, 100, 200)).toBe(2);
    expect(pinchScale(2, 100, 50)).toBe(1);
    expect(pinchScale(3, 100, 400)).toBe(MAX_ZOOM);
    expect(pinchScale(1.5, 0, 200)).toBe(1.5);
  });

  it('không cho kéo khi chưa phóng và giới hạn kéo theo phần ảnh tràn khung', () => {
    const frame = { width: 300, height: 400 };
    expect(clampPan({ x: 50, y: -50 }, 1, frame)).toEqual({ x: 0, y: 0 });
    // Tỷ lệ 2 → tràn 150 mỗi bên ngang, 200 mỗi bên dọc.
    expect(clampPan({ x: 500, y: -500 }, 2, frame)).toEqual({ x: 150, y: -200 });
    expect(clampPan({ x: 20, y: 30 }, 2, frame)).toEqual({ x: 20, y: 30 });
    expect(clampPan({ x: NaN, y: Infinity }, 2, frame)).toEqual({ x: 0, y: 0 });
  });

  it('chạm đúp chuyển giữa vừa khung và phóng to', () => {
    expect(toggleZoom(1)).toBe(DOUBLE_TAP_ZOOM);
    expect(toggleZoom(3)).toBe(MIN_ZOOM);
  });

  it('bước phóng/thu cho accessibility action và định dạng phần trăm', () => {
    expect(stepZoom(1, 1)).toBe(1.5);
    expect(stepZoom(1, -1)).toBe(1);
    expect(stepZoom(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
    expect(formatZoomPercent(2.5)).toBe('250%');
  });
});
