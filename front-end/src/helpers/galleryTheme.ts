/** Palette + architectural vocabulary. Public slugs come from GET /rooms, independent of locale. */
export interface GalleryTheme {
  motif: 'aura' | 'relief' | 'wing' | 'orbit' | 'imperial' | 'lotus';
  wall: string;
  stone: string;
  floor: string;
  panel: string;
  metal: string;
  light: string;
  accent: string;
  ink: string;
}

const AURA: GalleryTheme = {
  motif: 'aura', wall: '#c7bdaa', stone: '#dfd4bf', floor: '#8c8276', panel: '#44332c',
  metal: '#b79564', light: '#ffe8cc', accent: '#ffda99', ink: '#ffdfa4',
};

const THEMES = new Map<string, GalleryTheme>([
  ['phong-lich-su-quan-su-viet-nam', {
    motif: 'relief', wall: '#51483f', stone: '#62694c', floor: '#71685f', panel: '#292824',
    metal: '#a88752', light: '#ffdfb8', accent: '#ffc57e', ink: '#e5dccb',
  }],
  ['phong-lich-su-phong-khong-khong-quan', {
    motif: 'wing', wall: '#a5adb5', stone: '#929da8', floor: '#79828c', panel: '#344b60',
    metal: '#b8bec5', light: '#fff9f0', accent: '#b6dcff', ink: '#e7e7e2',
  }],
  ['phong-cong-nghe-tien-tien', {
    motif: 'orbit', wall: '#38495f', stone: '#556378', floor: '#4a5a70', panel: '#111e30',
    metal: '#b8c4d0', light: '#e8f0f5', accent: '#73bfe8', ink: '#e8f0f5',
  }],
  ['phong-lich-su-viet-nam', {
    motif: 'imperial', wall: '#c7ad88', stone: '#b89470', floor: '#897568', panel: '#503526',
    metal: '#a8894d', light: '#ffe4bf', accent: '#ffd28b', ink: '#e8dcc6',
  }],
  ['phong-nghe-thuat-viet-nam', {
    motif: 'lotus', wall: '#e8e0d0', stone: '#eee5d3', floor: '#aa9e87', panel: '#345c4d',
    metal: '#b39a70', light: '#fff0d9', accent: '#ffe0ad', ink: '#553818',
  }],
]);

export function getGalleryTheme(slug?: string): GalleryTheme {
  return (slug && THEMES.get(slug)) || AURA;
}
