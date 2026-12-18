import { ActionIcon, Button } from '@mantine/core';
import { IconHeart, IconHeartFilled } from '@tabler/icons-react';
import { favoritesStore, isSameExhibit, toggleFavorite } from '@/helpers/visitorState';
import type { VisitorExhibitRef } from '@/helpers/visitorState';
import { useVisitorStore } from '@/hooks/useVisitorStore';
import { usePublicLocale } from '@/core/i18n/public-locale';

export function FavoriteButton({ target, name, isIcon, onRemove }: {
  target: VisitorExhibitRef; name: string; isIcon?: boolean; onRemove?: () => void;
}) {
  const { value } = useVisitorStore(favoritesStore);
  const { t } = usePublicLocale();
  const isFavorite = value.some(ref => isSameExhibit(ref, target));
  const Icon = isFavorite ? IconHeartFilled : IconHeart;
  const ariaLabel = t('ui.favorite.aria', 'Yêu thích {name}', { name });
  const label = isFavorite ? t('ui.favorite.added', 'Đã yêu thích') : t('ui.favorite.add', 'Yêu thích');
  const toggle = () => {
    favoritesStore.update(refs => toggleFavorite(refs, target));
    if (isFavorite) onRemove?.();
  };
  if (isIcon) return <ActionIcon variant="default" size={40} radius="xl" aria-pressed={isFavorite} aria-label={ariaLabel} title={label} onClick={toggle}>
    <Icon size={18} aria-hidden="true" />
  </ActionIcon>;
  return <Button variant={isFavorite ? 'light' : 'default'} size="sm" aria-pressed={isFavorite}
    aria-label={ariaLabel} leftSection={<Icon size={16} aria-hidden="true" />} onClick={toggle}>
    {label}
  </Button>;
}
