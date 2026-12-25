import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { Badge, Button, Stack, Text, Title } from '@mantine/core';
import { IconCube, IconRotate360, IconX } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { ExhibitImage } from '@/shared/components/media/ExhibitImage';
import { IMAGE_SIZES, smallestImageUrl } from '@/shared/components/media/responsive-image';
import { AudioPlayer } from '@/shared/components/media/AudioPlayer';
import { availableAudioLocales, selectAudioTrack, type AudioTrackLocale } from '@/helpers/localizeExhibit';
import { LOCALES } from '@/services/translations.service';
import { MediaCreditList } from './MediaCreditList';
import { HotspotStory } from './HotspotStory';
import { ObjectViewer } from './ObjectViewer';
import type { resolveHotspotStory, SelectHotspot } from '@/helpers/hotspotStory';
import classes from './ExhibitDetailPanel.module.css';
import { usePublicT } from '@/core/i18n/public-locale';

/** Nonmodal so the scene and room selector stay usable. CMS preview omits the 2D link (drafts have no public page). */
export function ExhibitDetailPanel({ display, onClose, detail2dHref, onRead2d, onReport, onOpen3d, objects, onSelectObject, story, onSelectHotspot, onCloseStory }: {
  display: MuseumDisplay;
  onClose: () => void;
  detail2dHref?: string;
  onRead2d?: (event: MouseEvent) => void;
  onReport?: () => void;
  /** Có thì hiện nút vào phòng 3D ngay trong khung chi tiết. */
  onOpen3d?: () => void;
  /** Có thì hiện nút xem riêng mô hình; danh sách dùng để chuyển hiện vật ngay trong đó. */
  objects?: readonly MuseumDisplay[];
  onSelectObject?: (id: string) => void;
  story?: ReturnType<typeof resolveHotspotStory>;
  onSelectHotspot?: SelectHotspot;
  onCloseStory?: () => void;
}) {
  const t = usePublicT();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const hasStory = !!story;
  const [isObjectOpen, setIsObjectOpen] = useState(false);
  const viewObjectRef = useRef<HTMLButtonElement>(null);
  const canViewObject = !!display.model && !!objects && !!onSelectObject;
  const isViewingObject = canViewObject && isObjectOpen;
  const wasViewingObjectRef = useRef(false);
  useEffect(() => {
    if (wasViewingObjectRef.current && !isViewingObject) viewObjectRef.current?.focus({ preventScroll: true });
    wasViewingObjectRef.current = isViewingObject;
  }, [isViewingObject]);
  const [imageRatio, setImageRatio] = useState(4 / 3);
  const displayLocale = display.displayLocale ?? display.audioLocale ?? 'vi';
  const audioScopeKey = `${display.roomId ?? ''}:${display.id}:${displayLocale}`;
  const [audioOverride, setAudioOverride] = useState<{ key: string; locale: AudioTrackLocale } | null>(null);
  const activeOverride = audioOverride?.key === audioScopeKey ? audioOverride.locale : null;
  const availableLocales = availableAudioLocales(display.audioTracks);
  const resolvedAudio = display.audioTracks
    ? selectAudioTrack(display.audioTracks, displayLocale, activeOverride)
    : { track: display.audio ?? null, trackLocale: display.audioLocale ?? 'vi' as AudioTrackLocale };
  const activeAudio = resolvedAudio.track;
  const activeAudioLocale = resolvedAudio.trackLocale;
  const audioLanguageNote = activeAudio && activeAudioLocale !== displayLocale
    ? LOCALES.find((item) => item.code === activeAudioLocale)?.label ?? null
    : null;
  const overrideTranscript = display.transcriptIsOriginal && activeOverride ? activeAudio?.transcript?.trim() || null : null;
  const shownTranscript = overrideTranscript ?? display.transcript ?? null;
  const shownTranscriptLocale = overrideTranscript ? activeAudioLocale : (display.transcriptLocale ?? 'vi');
  const showOriginalTranscriptNote = Boolean(shownTranscript?.trim()) && Boolean(display.transcriptIsOriginal) && shownTranscriptLocale !== displayLocale;
  const transcriptFallbackLabel = LOCALES.find((item) => item.code === shownTranscriptLocale)?.label ?? null;
  useEffect(() => {
    if (!document.activeElement?.matches('[data-hotspot-control]') && !document.activeElement?.closest('[data-exhibit-search]')) titleRef.current?.focus();
  }, [display.id]);
  useEffect(() => { if (hasStory && panelRef.current) panelRef.current.scrollTop = 0; }, [hasStory]);
  return (
    <aside ref={panelRef} aria-label={t('ui.panel.aria', 'Chi tiết hiện vật')} className={classes.panel}>
      {isViewingObject && <ObjectViewer display={display} objects={objects} onSelect={onSelectObject} onBack={() => setIsObjectOpen(false)} />}
      {/* Ẩn chứ không gỡ phần thông tin: thuyết minh đang phát vẫn nghe tiếp khi xem riêng hiện vật. */}
      <Stack gap="lg" className={isViewingObject ? classes.behindObject : undefined}>
        <div className={classes.header}>
          <Badge color="teal.9" variant="light">{t('ui.panel.viewing', 'Đang xem')}</Badge>
          <Button variant="subtle" color="dark" onClick={onClose} aria-label={t('ui.panel.close-aria', 'Đóng chi tiết hiện vật')}>
            <span className={classes.closeText}>{t('ui.panel.close', 'Đóng ×')}</span><IconX className={classes.closeIcon} size={22} stroke={1.5} aria-hidden="true" />
          </Button>
        </div>
        <Title ref={titleRef} tabIndex={-1} order={2} size="h3" className={classes.title} data-exhibit-detail-title>{display.title}</Title>
        {story && onSelectHotspot && onCloseStory && <HotspotStory story={story} exhibitTitle={display.title}
          onSelect={id => onSelectHotspot(display.id, id)} onClose={onCloseStory} />}
        <div className={classes.actions}>
          {onOpen3d && <Button className={classes.open3d} leftSection={<IconCube size={20} stroke={1.5} aria-hidden="true" />} onClick={onOpen3d}>{t('ui.tour.open', 'Mở phòng 3D')}</Button>}
          {canViewObject && <Button ref={viewObjectRef} className={classes.viewObject} leftSection={<IconRotate360 size={20} stroke={1.5} aria-hidden="true" />} onClick={() => setIsObjectOpen(true)}>{t('ui.object.view', 'Xem riêng hiện vật')}</Button>}
          {detail2dHref && <Link to={detail2dHref} onClick={onRead2d}>{t('ui.panel.read-2d', 'Đọc chi tiết 2D')}</Link>}
        </div>
        {onReport && <Button variant="default" className={classes.report} onClick={onReport}>{t('ui.common.report-content', 'Báo nội dung')}</Button>}
        <div className={classes.media} style={{ '--ratio': imageRatio } as CSSProperties}>
          {display.image && <img className={classes.ambient} src={smallestImageUrl(display.image.url, display.image)} alt="" referrerPolicy="no-referrer"
            onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setImageRatio(naturalWidth / naturalHeight || 4 / 3)} />}
          <ExhibitImage image={display.image} sizes={IMAGE_SIZES.panel} shape={display.shape} color={display.color} className={classes.preview} />
        </div>
        {!onOpen3d && display.model && <Text size="sm" c="teal.9">{t('ui.panel.model-hint', 'Khám phá mô hình hiện vật trong phòng 3D.')}</Text>}
        <div className={classes.audioBlock}>
          <AudioPlayer
            key={`${display.roomId}:${display.id}:${activeAudioLocale}`}
            src={activeAudio?.audio.url}
            subtitleUrl={activeAudio?.subtitle?.url}
            locale={activeAudioLocale}
            availableLocales={availableLocales}
            onLocaleChange={(next) => setAudioOverride({ key: audioScopeKey, locale: next })}
          />
          {audioLanguageNote && (
            <Text size="xs" c="dimmed" className={classes.note}>
              {t('ui.exhibit.audioLanguage', 'Thuyết minh và phụ đề hiện có bằng {language}.', { language: audioLanguageNote })}
            </Text>
          )}
        </div>
        <section aria-label={t('ui.panel.description-aria', 'Mô tả hiện vật')}>
          <Title order={3} size="h5" mb="xs">{t('ui.exhibit.story', 'Câu chuyện hiện vật')}</Title>
          <Text size="sm" className={classes.body}>{display.description || t('ui.common.no-description', 'Chưa có mô tả.')}</Text>
        </section>
        {shownTranscript?.trim() && <section aria-label={t('ui.exhibit.transcript', 'Bản thuyết minh')}>
          <Title order={3} size="h5" mb="xs">{t('ui.exhibit.transcript', 'Bản thuyết minh')}</Title>
          {showOriginalTranscriptNote && (
            <Text size="xs" c="dimmed" mb="xs" className={classes.note}>
              {shownTranscriptLocale === 'vi'
                ? t('ui.exhibit.transcriptOriginal', 'Chưa có bản dịch thuyết minh, đang hiển thị bản tiếng Việt gốc.')
                : t('ui.exhibit.audioLanguage', 'Thuyết minh và phụ đề hiện có bằng {language}.', { language: transcriptFallbackLabel ?? 'English' })}
            </Text>
          )}
          <Text size="sm" className={classes.body}>{shownTranscript}</Text>
        </section>}
        {!story && !!display.hotspots?.length && <section aria-label={t('ui.exhibit.hotspots', 'Điểm chú ý')}>
          <Title order={3} size="h5" mb="sm">{t('ui.exhibit.hotspots', 'Điểm chú ý')}</Title>
          <Stack gap="md">{display.hotspots.map((hotspot, index) => <div key={`${hotspot.id}-${index}`}>
            {onSelectHotspot ? <Button fullWidth variant="light" color="teal.9" className={classes.storyChoice}
              onClick={() => {
                titleRef.current?.focus({ preventScroll: true });
                onSelectHotspot(display.id, hotspot.id);
              }}>{hotspot.label || display.title}</Button>
              : <Text fw={600} size="sm" className={classes.body}>{hotspot.label}</Text>}
            <Text size="sm" className={classes.body}>{hotspot.body}</Text>
          </div>)}</Stack>
        </section>}
        {!!display.credits?.length && <section aria-label={t('ui.panel.credits-aria', 'Nguồn và bản quyền')}>
          <Title order={3} size="h5" mb="xs">{t('ui.exhibit.credits', 'Nguồn & bản quyền')}</Title>
          <Text size="sm" component="div" className={classes.body}><MediaCreditList credits={display.credits} /></Text>
        </section>}
        {display.isOutsideRoom && <Text size="sm">{t('ui.panel.outside', 'Hiện vật nằm ngoài phạm vi phòng 3D. Thông tin vẫn có thể đọc tại đây.')}</Text>}
        <Text size="xs" c="dimmed" className={classes.hint}>{t('ui.panel.hint', 'Escape để đóng · Chọn hiện vật khác để tiếp tục khám phá')}</Text>
      </Stack>
    </aside>
  );
}
