import { distortTan, getVrOptics, metersToDp, screenFromDp, VR_LENS } from './vrOptics';

describe('vrOptics', () => {
  it('đổi dp sang mét và ngược lại', () => {
    const screen = screenFromDp(411, 891);
    expect(screen.short).toBeCloseTo(0.0652, 3);
    expect(screen.long).toBeCloseTo(0.1414, 3);
    expect(metersToDp(screen.long)).toBeCloseTo(891, 6);
  });

  it('không phụ thuộc thứ tự hai cạnh', () => {
    expect(screenFromDp(891, 411)).toEqual(screenFromDp(411, 891));
  });

  it('méo tăng dần từ tâm ra rìa', () => {
    expect(distortTan(0)).toBe(0);
    expect(distortTan(0.1) / 0.1).toBeLessThan(distortTan(0.8) / 0.8);
    expect(distortTan(1)).toBeCloseTo(1 + VR_LENS.k1 + VR_LENS.k2, 6);
  });

  it.each([[360, 640], [411, 891], [430, 932], [820, 1180]])('tầm nhìn hợp lệ trên màn hình %sx%s', (width, height) => {
    const optics = getVrOptics(screenFromDp(width, height));
    for (const tan of [optics.side, optics.inner, optics.outer]) {
      expect(tan).toBeGreaterThan(0.3);
      expect(tan).toBeLessThanOrEqual(VR_LENS.maxTan);
    }
  });

  it('điện thoại phổ biến nhìn ra ngoài rộng hơn nhìn vào trong', () => {
    const optics = getVrOptics(screenFromDp(411, 891));
    expect(optics.outer).toBeGreaterThan(optics.inner);
  });
});
