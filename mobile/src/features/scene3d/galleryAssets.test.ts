import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import { galleryAsset } from './galleryAssets';

afterEach(() => { jest.restoreAllMocks(); });

describe('galleryAsset', () => {
  it('trả về URL ảnh trên web', () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    const fromModule = jest.spyOn(Asset, 'fromModule').mockReturnValue({ uri: '/assets/limestone-color.png' } as Asset);

    expect(galleryAsset('limestone-color')).toBe('/assets/limestone-color.png');
    expect(fromModule).toHaveBeenCalledTimes(1);
  });

  it('giữ nguyên mã module trên điện thoại để R3F tự tải', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const fromModule = jest.spyOn(Asset, 'fromModule');

    expect(typeof galleryAsset('limestone-color')).not.toBe('string');
    expect(fromModule).not.toHaveBeenCalled();
  });
});
