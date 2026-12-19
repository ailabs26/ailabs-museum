import { Button, Title } from '@mantine/core';
import { usePublicErrorText, usePublicLocale } from '@/core/i18n/public-locale';
import { availableAudioLocales, hasTranslation, localizedAltText, localizeExhibit, resolveLocalizedTranscript, selectAudioTrack, type AudioTrackLocale } from '@/helpers/localizeExhibit';
import { LOCALES } from '@/services/translations.service';
import { IconChevronRight, IconCube } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, useParams } from 'react-router-dom';
import { z } from 'zod';
import { MediaCreditList } from '@/components/museum/MediaCreditList';
import { GuidedTour2DControls } from '@/components/museum/GuidedTour2DControls';
import { collectMediaCredits } from '@/helpers/mediaCredits';
import { GUIDED_TOUR_2D_MESSAGES } from '@/helpers/guidedTour2dMessages';
import { GUIDED_TOUR_MESSAGES } from '@/helpers/guidedTourMessages';
import { guidedTour3dPath } from '@/helpers/guidedTour2dNavigation';
import { useMuseumRooms } from '@/hooks/useMuseumRooms';
import { useGuidedTour2D } from '@/hooks/useGuidedTour2D';
import { ExhibitGrid } from '@/shared/components/data/ExhibitGrid';
import { ExhibitImage } from '@/shared/components/media/ExhibitImage';
import { IMAGE_SIZES, responsiveFields, smallestImageUrl } from '@/shared/components/media/responsive-image';
import { AudioPlayer } from '@/shared/components/media/AudioPlayer';
import { PublicReportModal } from '@/shared/components/feedback/PublicReportModal';
import { favoritesStore, readingStore, recentStore, rememberExhibit } from '@/helpers/visitorState';
import { useVisitorStore } from '@/hooks/useVisitorStore';
import { FavoriteButton } from './visitor/FavoriteButton';
import { VisitorStorageStatus } from './visitor/VisitorStorageStatus';
import { ReadingControls } from './visitor/ReadingControls';
import { VisitorNotes } from './visitor/VisitorNotes';
import classes from './ExhibitDetailPage.module.css';
import { usePageTitle, useSocialMeta } from '@/hooks/usePageTitle';

export function ExhibitDetailPage() {
  const { locale, t } = usePublicLocale();
  const tourMessages = GUIDED_TOUR_2D_MESSAGES[locale as keyof typeof GUIDED_TOUR_2D_MESSAGES]
    ?? GUIDED_TOUR_2D_MESSAGES.vi;
  const guidedMessages = GUIDED_TOUR_MESSAGES[locale] ?? GUIDED_TOUR_MESSAGES.vi;
  const errorText = usePublicErrorText();
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [audioOverride, setAudioOverride] = useState<{ key: string; locale: AudioTrackLocale } | null>(null);
  const favorites = useVisitorStore(favoritesStore);
  const reading = useVisitorStore(readingStore);
  const { roomSlug, exhibitId } = useParams<{ roomSlug: string; exhibitId: string }>();
  const { rooms, room, selectedRoom } = useMuseumRooms(roomSlug ?? '');
  const isValidId = z.string().uuid().safeParse(exhibitId).success;
  const detail = rooms.isSuccess && selectedRoom && room.isSuccess ? room.data : undefined;
  const found = detail && isValidId ? detail.exhibits.find((item) => item.id === exhibitId) : undefined;
  const exhibit = found ? localizeExhibit(found, locale) : undefined;
  const related = exhibit && detail ? detail.exhibits.filter((item) => item.id !== exhibit.id)
    .sort((left, right) => left.displayOrder - right.displayOrder || left.id.localeCompare(right.id))
    .slice(0, 3).map((item) => localizeExhibit(item, locale)) : [];
  const tour2d = useGuidedTour2D({
    room: detail && !room.isError ? detail : undefined,
    publicRooms: rooms.isSuccess && !rooms.isError && !rooms.isFetching ? rooms.data : undefined,
    route: selectedRoom ? { roomId: selectedRoom.id, exhibitId: exhibitId ?? null } : undefined,
  });
  const tourStepExhibit = detail?.exhibits.find((item) => item.id === tour2d.currentStep?.exhibitId);
  const tourStepExhibitName = tourStepExhibit ? localizeExhibit(tourStepExhibit, locale).name : undefined;
  const recovery = tour2d.isSameRoom && !tour2d.isCurrentRoute && tour2d.currentStep ? (
    <section className={classes.tourRecovery} aria-label={t('ui.guided2d.recovery-label', tourMessages.recoveryLabel)}>
      <p role="status">{t('ui.guided2d.route-drift', tourMessages.routeDrift, {
        exhibit: tourStepExhibitName ?? tour2d.currentStep.exhibitId,
      })}</p>
      <div className={classes.headerActions}>
        <Button color="teal.9" onClick={() => tour2d.continueToCurrent(detail)}>
          {t('ui.guided2d.return', tourMessages.returnToStep)}
        </Button>
        <Button variant="default" onClick={tour2d.exit}>{t('ui.guided.exit', guidedMessages.exit)}</Button>
      </div>
    </section>
  ) : null;
  usePageTitle(exhibit?.name ?? t('ui.exhibit.page-title', 'Chi tiết hiện vật'));
  // Chia sẻ liên kết hiện vật hiển thị đúng tên + mô tả; chưa tải xong thì dùng mặc định.
  useSocialMeta(
    exhibit ? t('ui.meta.title', '{page} — Aura Museum', { page: exhibit.name }) : t('ui.meta.home-title', 'Aura Museum — Nghệ thuật và di sản'),
    exhibit?.description?.slice(0, 200) || t('ui.meta.description', 'Khám phá nghệ thuật và di sản cùng Aura Museum. Mỗi hiện vật mở ra một câu chuyện trong không gian bảo tàng số.'),
  );
  const [imageRatio, setImageRatio] = useState(4 / 3);
  const viewedRef = useRef<string | null>(null);
  const validRoomId = exhibit?.roomId;
  const validExhibitId = exhibit?.id;
  const canRecordView = rooms.isSuccess && !rooms.isFetching && room.isSuccess && !room.isFetching;
  useEffect(() => {
    if (!canRecordView || !validRoomId || !validExhibitId) return;
    const key = `${validRoomId}:${validExhibitId}`;
    if (viewedRef.current === key) return;
    viewedRef.current = key;
    recentStore.update(refs => rememberExhibit(refs, { roomId: validRoomId, exhibitId: validExhibitId }));
  }, [canRecordView, validRoomId, validExhibitId]);
  const credits = exhibit ? collectMediaCredits(exhibit) : [];
  // Chọn bản thu theo ngôn ngữ UI (hiện có vi/en) hoặc bản thu khách tự chọn.
  const audioScopeKey = `${detail?.id ?? ''}:${exhibit?.id ?? ''}:${locale}`;
  const activeOverride = audioOverride?.key === audioScopeKey ? audioOverride.locale : null;
  const availableLocales = availableAudioLocales(exhibit?.audio);
  const { track: audio, trackLocale: audioLocale } = selectAudioTrack(exhibit?.audio, locale, activeOverride);
  // Audio/phụ đề đang ở ngôn ngữ khác ngôn ngữ UI → báo khách để không hiểu nhầm.
  const audioLanguageNote = audio && audioLocale !== locale
    ? LOCALES.find((item) => item.code === audioLocale)?.label ?? null
    : null;
  const transcriptInfo = exhibit ? resolveLocalizedTranscript(exhibit, locale) : { text: null, locale: null, isFallback: false };
  const overrideTranscript = transcriptInfo.isFallback && activeOverride ? audio?.transcript?.trim() || null : null;
  const transcript = overrideTranscript ?? transcriptInfo.text;
  const transcriptLocale = overrideTranscript ? audioLocale : transcriptInfo.locale;
  const description = exhibit?.description.trim();
  const transcriptIsOriginal = Boolean(transcript?.trim()) && transcriptInfo.isFallback && transcriptLocale !== locale;
  const transcriptFallbackLabel = LOCALES.find((item) => item.code === transcriptLocale)?.label ?? null;

  let statusTitle: string | undefined;
  let statusMessage: string | undefined;
  let isLoading = false;
  let isError = false;
  if (!isValidId) {
    statusTitle = t('ui.exhibit.invalid-link', 'Đường dẫn hiện vật không hợp lệ');
    statusMessage = t('ui.exhibit.invalid-link-detail', 'Mã hiện vật trong đường dẫn không đúng định dạng.');
  } else if (rooms.isPending) {
    statusTitle = t('ui.exhibit.page-title', 'Chi tiết hiện vật');
    statusMessage = t('ui.rooms.loading', 'Đang tải danh sách phòng…');
    isLoading = true;
  } else if (rooms.isError) {
    statusTitle = t('ui.exhibit.load-error', 'Không tải được nội dung');
    statusMessage = errorText(rooms.error);
    isError = true;
  } else if (!selectedRoom) {
    statusTitle = t('ui.exhibit.room-not-found', 'Không tìm thấy phòng trưng bày');
    statusMessage = t('ui.exhibit.room-not-found-detail', 'Phòng trong đường dẫn không có trong danh sách công khai.');
  } else if (room.isPending) {
    statusTitle = t('ui.exhibit.page-title', 'Chi tiết hiện vật');
    statusMessage = t('ui.exhibit.loading', 'Đang tải hiện vật…');
    isLoading = true;
  } else if (room.isError) {
    statusTitle = t('ui.exhibit.load-error', 'Không tải được nội dung');
    statusMessage = errorText(room.error);
    isError = true;
  } else if (!exhibit) {
    statusTitle = t('ui.exhibit.not-found', 'Không tìm thấy hiện vật');
    statusMessage = t('ui.exhibit.not-found-detail', 'Hiện vật không có trong bộ sưu tập công khai của phòng này.');
  }

  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // Không để focus kéo trang xuống: ảnh ở đỉnh phải hiện trọn (PublicLayout lo vị trí cuộn).
    if (!isLoading) titleRef.current?.focus({ preventScroll: true });
  }, [roomSlug, exhibitId, statusTitle, isLoading]);

  return (
    <div className={classes.page}>
      {statusTitle ? <div className={classes.status}>
        <Title ref={titleRef} tabIndex={-1} order={1} className={classes.title}>{statusTitle}</Title>
        <p role={isError ? 'alert' : isLoading ? 'status' : undefined} className={classes.body}>{statusMessage}</p>
        {isError && <Button mt="md" onClick={() => void (rooms.isError ? rooms.refetch() : room.refetch())}>{t('ui.common.retry', 'Thử lại')}</Button>}
        {recovery}
        {!isLoading && <Link className={classes.backLink} to="/collection">{t('ui.exhibit.back-to-collection', 'Về bộ sưu tập')}</Link>}
      </div> : detail && exhibit ? <article aria-labelledby="exhibit-title">
        <div className={classes.stage} data-vitrine data-under-header style={{ '--ratio': imageRatio } as CSSProperties}>
        {exhibit.image && <img key={exhibit.image.url} className={classes.ambient} src={smallestImageUrl(exhibit.image.url, exhibit.image)} alt="" referrerPolicy="no-referrer"
          onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setImageRatio(naturalWidth / naturalHeight || 4 / 3)} />}
        <nav className={classes.breadcrumb} aria-label={t('ui.exhibit.breadcrumb', 'Đường dẫn hiện vật')}>
          <ol>
            <li><Link to="/collection">{t('ui.nav.collection', 'Bộ sưu tập')}</Link></li>
            <li>
              <IconChevronRight size={14} aria-hidden="true" />
              <Link to={`/collection?${new URLSearchParams({ room: detail.slug })}`}
                aria-label={`${detail.name} — ${t('ui.exhibit.back-to-room', 'Quay lại bộ sưu tập của phòng này')}`}>{detail.name}</Link>
            </li>
            <li><IconChevronRight size={14} aria-hidden="true" /><span aria-current="page">{exhibit.name}</span></li>
          </ol>
        </nav>
        <header className={classes.hero}>
          <div className={classes.intro} data-motion="enter">
            <Title ref={titleRef} tabIndex={-1} order={1} id="exhibit-title" className={classes.title}>{exhibit.name}</Title>
            {description && <p className={classes.summary}>{description}</p>}
            {!hasTranslation(exhibit, locale) && (
              <p role="note" className={classes.note}>{t('ui.exhibit.translationMissing', 'Chưa có bản dịch, đang hiển thị tiếng Việt.')}</p>
            )}
          </div>
          <div className={classes.poster} data-motion="enter" data-motion-delay="1">
            <ExhibitImage key={`${detail.id}:${exhibit.id}`}
              image={exhibit.image
                ? { url: exhibit.image.url, alt: localizedAltText(exhibit.image.altText, locale, exhibit.name), ...responsiveFields(exhibit.image) }
                : null} sizes={IMAGE_SIZES.detail}
              shape={exhibit.placeholderShape} color={exhibit.placeholderColor} className={classes.preview} loading="eager" fetchPriority="high" />
          </div>
          <div className={classes.actions} data-motion="enter" data-motion-delay="2">
            {(!tour2d.isSameRoom || !tour2d.isCurrentRoute) && <Link className={classes.jump3d}
              to={tour2d.isSameRoom && tour2d.currentStep
                ? guidedTour3dPath(detail.slug, tour2d.currentStep.exhibitId)
                : guidedTour3dPath(detail.slug, exhibit.id)}
              onClick={tour2d.isSameRoom ? tour2d.pause : undefined}>
              <IconCube size={18} aria-hidden="true" /> {tour2d.isSameRoom
                ? t('ui.guided2d.continue-3d', tourMessages.continue3d)
                : t('ui.exhibit.view-3d', 'Xem trong không gian 3D')}
            </Link>}
            <FavoriteButton isIcon target={{ roomId: detail.id, exhibitId: exhibit.id }} name={exhibit.name} />
            {!tour2d.isSameRoom && <Button className={classes.quiet} variant="transparent" onClick={() => tour2d.startFromExhibit(detail, exhibit.id)}>
              {t('ui.guided2d.start-from-exhibit', tourMessages.startFromExhibit)}
            </Button>}
            <VisitorStorageStatus error={favorites.error} />
          </div>
          <div className={classes.audioDock}>
            <AudioPlayer
              key={`${detail.id}:${exhibit.id}:${audioLocale}`}
              src={audio?.audio.url}
              subtitleUrl={audio?.subtitle?.url}
              locale={audioLocale}
              availableLocales={availableLocales}
              onLocaleChange={(next) => setAudioOverride({ key: audioScopeKey, locale: next })}
            />
            {audioLanguageNote && <p className={classes.note}>
              {t('ui.exhibit.audioLanguage', 'Thuyết minh và phụ đề hiện có bằng {language}.', { language: audioLanguageNote })}
            </p>}
          </div>
        </header>
        </div>
        <div className={classes.inset}>
        {tour2d.isCurrentRoute && tour2d.status !== 'idle' && <GuidedTour2DControls
          roomName={detail.name} exhibitName={exhibit.name} status={tour2d.status}
          currentIndex={tour2d.currentIndex} total={tour2d.total} canPrevious={tour2d.canPrevious}
          onPrevious={tour2d.previous} onPause={tour2d.pause} onResume={tour2d.resume}
          onNext={tour2d.next} onExit={tour2d.exit} onRestart={() => tour2d.restart(detail)}
          onContinue3D={() => tour2d.continueIn3D(detail)} />}
        {recovery}
        <div className={`${classes.content} ${reading.value.enabled ? classes.reading : ''}`}
          style={{ '--reading-scale': reading.value.fontScale } as CSSProperties}>
          <div className={classes.sections}>
            <section aria-labelledby="exhibit-description-title" data-motion="reveal">
              <Title order={2} id="exhibit-description-title" className={classes.sectionTitle}>{t('ui.exhibit.story', 'Câu chuyện hiện vật')}</Title>
              <p className={classes.body}>{description ? exhibit.description : t('ui.common.no-description', 'Chưa có mô tả.')}</p>
            </section>
            {transcript?.trim() && <section aria-labelledby="exhibit-transcript-title" data-motion="reveal">
              <Title order={2} id="exhibit-transcript-title" className={classes.sectionTitle}>{t('ui.exhibit.transcript', 'Bản thuyết minh')}</Title>
              {transcriptIsOriginal && <p className={classes.note}>
                {transcriptLocale === 'vi'
                  ? t('ui.exhibit.transcriptOriginal', 'Chưa có bản dịch thuyết minh, đang hiển thị bản tiếng Việt gốc.')
                  : t('ui.exhibit.audioLanguage', 'Thuyết minh và phụ đề hiện có bằng {language}.', { language: transcriptFallbackLabel ?? 'English' })}
              </p>}
              <p className={classes.body}>{transcript}</p>
            </section>}
            {exhibit.hotspots.length > 0 && <section aria-labelledby="exhibit-hotspots-title" data-motion="reveal">
              <Title order={2} id="exhibit-hotspots-title" className={classes.sectionTitle}>{t('ui.exhibit.hotspots', 'Điểm chú ý')}</Title>
              <ul className={classes.hotspots} aria-label={t('ui.exhibit.hotspots-aria', 'Điểm chú ý của hiện vật')}>
                {[...exhibit.hotspots].sort((left, right) => left.displayOrder - right.displayOrder || left.id.localeCompare(right.id))
                  .map((hotspot) => <li key={hotspot.id}>
                    <p className={classes.hotspotLabel}>{hotspot.label}</p>
                    <p className={classes.body}>{hotspot.body}</p>
                  </li>)}
              </ul>
            </section>}
            {credits.length > 0 && <section className={classes.credits} aria-labelledby="exhibit-credits-title" data-motion="reveal">
              <Title order={2} id="exhibit-credits-title" className={classes.sectionTitle}>{t('ui.exhibit.credits', 'Nguồn & bản quyền')}</Title>
              <MediaCreditList credits={credits} className={classes.body} />
            </section>}
          </div>
          <div className={classes.tools} data-motion="reveal">
            <ReadingControls />
            <VisitorNotes key={`${detail.id}:${exhibit.id}`} target={{ roomId: detail.id, exhibitId: exhibit.id }} />
            <Button className={classes.quiet} variant="transparent" onClick={() => setIsReportOpen(true)}>{t('ui.common.report-content', 'Báo nội dung')}</Button>
          </div>
        </div>
        {related.length > 0 && <section className={classes.related} aria-labelledby="exhibit-related-title">
          <Title order={2} id="exhibit-related-title" className={classes.sectionTitle} data-motion="reveal">
            {t('ui.exhibit.related', 'Hiện vật khác trong cùng phòng')}
          </Title>
          <ExhibitGrid exhibits={related} roomSlug={detail.slug} />
        </section>}
        </div>
      </article> : null}
      {exhibit && isReportOpen && <PublicReportModal key={`${exhibit.id}:${exhibit.revisionId}`} exhibitId={exhibit.id}
        reportedRevisionId={exhibit.revisionId} opened onClose={() => setIsReportOpen(false)} />}
    </div>
  );
}
