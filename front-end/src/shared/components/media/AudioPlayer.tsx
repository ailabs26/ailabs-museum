import { useCallback, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ActionIcon, Button, Group, Paper, Stack, Text } from '@mantine/core';
import { IconHeadphones, IconPlayerPause, IconPlayerPlay, IconVolume, IconVolume2, IconVolume3 } from '@tabler/icons-react';
import { usePublicT, type Translator } from '@/core/i18n/public-locale';
import { clampAudioTime, formatAudioTime, getSeekDuration } from '@/helpers/audioTime';
import { LOCALES } from '@/services/translations.service';
import classes from './AudioPlayer.module.css';

export interface AudioPlayerProps {
  src?: string | null;
  label?: string;
  subtitleUrl?: string | null;
  locale?: 'vi' | 'en';
  /** Các ngôn ngữ bản thu khả dụng; khi có từ 2 ngôn ngữ trở lên sẽ hiện nút chuyển trực tiếp. */
  availableLocales?: readonly ('vi' | 'en')[];
  onLocaleChange?: (locale: 'vi' | 'en') => void;
}

type PlayerStatus = 'empty' | 'ready' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

function statusText(status: PlayerStatus, t: Translator) {
  switch (status) {
    case 'empty': return t('ui.audio.status.empty', 'Chưa có audio');
    case 'loading': return t('ui.audio.status.loading', 'Đang mở audio…');
    case 'playing': return t('ui.audio.status.playing', 'Đang phát');
    case 'paused': return t('ui.audio.status.paused', 'Đã tạm dừng');
    case 'ended': return t('ui.audio.status.ended', 'Đã phát xong');
    case 'error': return t('ui.audio.status.error', 'Không phát được audio. Vui lòng thử lại.');
    default: return t('ui.audio.status.ready', 'Sẵn sàng phát');
  }
}

function AudioPlayerInstance({ source, label, subtitleUrl, locale, availableLocales, onLocaleChange }: {
  source: string | null; label: string; subtitleUrl?: string | null; locale: 'vi' | 'en';
  availableLocales?: readonly ('vi' | 'en')[]; onLocaleChange?: (locale: 'vi' | 'en') => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const trackRef = useRef<HTMLTrackElement>(null);
  const volumeId = useId();
  const requestRef = useRef(0);
  const hasMediaErrorRef = useRef(false);
  const captionsStoppedRef = useRef(true);
  const t = usePublicT();
  const [status, setStatus] = useState<PlayerStatus>(source ? 'ready' : 'empty');
  const [isPending, setIsPending] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [caption, setCaption] = useState('');
  const [subtitleFailed, setSubtitleFailed] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  // Mức âm lượng khác 0 gần nhất: bật lại tiếng sau khi kéo về 0 thì quay về mức này.
  const lastAudibleVolumeRef = useRef(1);
  const isSilent = muted || volume === 0;
  const syncTimeline = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextDuration = getSeekDuration(audio.duration);
    setDuration(nextDuration);
    setCurrentTime(nextDuration === null ? 0 : clampAudioTime(audio.currentTime, nextDuration));
  };
  const resetTimeline = () => { setCurrentTime(0); setDuration(null); };
  const updateCaption = useCallback(() => {
    const now = audioRef.current?.currentTime ?? 0;
    // Tua đúng mốc nối hai câu, trình duyệt trả cả câu vừa hết (endTime = now) lẫn câu mới: bỏ câu vừa hết.
    setCaption(captionsStoppedRef.current ? '' : Array.from(trackRef.current?.track.activeCues ?? [])
      .filter(cue => cue.endTime > now)
      .map(cue => (cue as VTTCue).getCueAsHTML().textContent ?? '').join('\n'));
  }, []);

  useLayoutEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (source) audio.setAttribute('src', source);
    const pauseForOtherGuide = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLAudioElement && target !== audio && target.dataset.guideAudio === 'true') {
        requestRef.current += 1;
        setIsPending(false);
        audio.pause();
      }
    };
    document.addEventListener('play', pauseForOtherGuide, true);
    return () => {
      requestRef.current += 1;
      document.removeEventListener('play', pauseForOtherGuide, true);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    };
  }, [source]);

  useLayoutEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = isSilent;
  }, [volume, isSilent]);

  useLayoutEffect(() => {
    const element = trackRef.current;
    if (!element) return;
    const track = element.track;
    const handleSubtitleError = () => { setSubtitleFailed(true); setCaption(''); };
    track.mode = 'hidden';
    track.addEventListener('cuechange', updateCaption);
    element.addEventListener('error', handleSubtitleError);
    return () => {
      track.removeEventListener('cuechange', updateCaption);
      element.removeEventListener('error', handleSubtitleError);
      track.mode = 'disabled';
    };
  }, [subtitleUrl, updateCaption]);

  const handlePlay = async () => {
    const audio = audioRef.current;
    if (!audio || isPending || !source) return;
    const request = requestRef.current + 1;
    requestRef.current = request;
    hasMediaErrorRef.current = false;
    captionsStoppedRef.current = false;
    setIsPending(true);
    setStatus('loading');
    try {
      if (status === 'error') audio.load();
      await audio.play();
    } catch {
      if (requestRef.current === request) setStatus('error');
    } finally {
      if (requestRef.current === request) setIsPending(false);
    }
  };

  const handlePause = () => audioRef.current?.pause();
  const handleStop = () => {
    captionsStoppedRef.current = true;
    requestRef.current += 1;
    setIsPending(false);
    const audio = audioRef.current;
    if (audio) { audio.pause(); audio.currentTime = 0; }
    syncTimeline();
    setCaption('');
    setStatus(source ? 'ready' : 'empty');
  };
  const isPlaying = status === 'playing';
  const isError = status === 'error';
  const handleSeek = (value: number) => {
    const audio = audioRef.current;
    if (!audio || !source || isError || hasMediaErrorRef.current) return;
    const nativeDuration = getSeekDuration(audio.duration);
    if (nativeDuration === null) return;
    const wasEnded = audio.ended || status === 'ended';
    try {
      captionsStoppedRef.current = false;
      audio.currentTime = clampAudioTime(value, nativeDuration);
      if (wasEnded) setStatus('paused');
    } catch {
      // A resource may reject seeking; always read back its actual position.
    }
    syncTimeline();
  };
  const handleVolumeChange = (value: number) => {
    setVolume(value);
    setMuted(false);
    if (value > 0) lastAudibleVolumeRef.current = value;
  };
  const handleToggleMute = () => {
    if (!isSilent) { setMuted(true); return; }
    setMuted(false);
    if (volume === 0) setVolume(lastAudibleVolumeRef.current);
  };
  const VolumeIcon = isSilent ? IconVolume3 : volume < 0.5 ? IconVolume2 : IconVolume;
  const buttonLabel = isError ? t('ui.common.retry', 'Thử lại')
    : isPlaying ? t('ui.audio.pause', 'Tạm dừng')
      : status === 'paused' ? t('ui.audio.resume', 'Tiếp tục') : t('ui.audio.play', 'Phát');

  return (
    <Paper component="section" aria-label={label} withBorder p="md" radius="md" className={classes.player}>
      <Stack gap="sm" className={classes.layout}>
        <audio
          ref={audioRef}
          data-guide-audio="true"
          src={source ?? undefined}
          crossOrigin="anonymous"
          preload="none"
          aria-hidden="true"
          onLoadedMetadata={syncTimeline}
          onDurationChange={syncTimeline}
          onTimeUpdate={syncTimeline}
          onSeeking={syncTimeline}
          onSeeked={() => { syncTimeline(); updateCaption(); }}
          onEmptied={resetTimeline}
          onPlaying={() => { if (!hasMediaErrorRef.current) { setIsPending(false); setStatus('playing'); syncTimeline(); updateCaption(); } }}
          onPause={() => { syncTimeline(); setStatus(current => current === 'playing' || current === 'loading' ? 'paused' : current); }}
          onEnded={() => { setIsPending(false); setStatus('ended'); syncTimeline(); }}
          onError={() => { hasMediaErrorRef.current = true; requestRef.current += 1; setIsPending(false); setStatus('error'); resetTimeline(); }}
        >
          {source && subtitleUrl && <track ref={trackRef} kind="subtitles" src={subtitleUrl} srcLang={locale} />}
        </audio>
        <div className={classes.header}>
          <div className={classes.title}><IconHeadphones size={20} aria-hidden="true" /><Text fw={600}>{label}</Text></div>
          <Text role={status === 'error' ? 'alert' : 'status'} aria-live="polite" size="sm" c={status === 'error' ? 'red' : 'dimmed'}>
            {statusText(status, t)}
          </Text>
        </div>
        {availableLocales && availableLocales.length > 1 && onLocaleChange && (
          <div className={classes.trackSwitch} role="group" aria-label={t('ui.audio.language-switch', 'Ngôn ngữ bản thu')}>
            {availableLocales.map((code) => {
              const active = code === locale;
              return (
                <Button key={code} size="compact-sm" variant={active ? 'filled' : 'default'}
                  styles={{ root: { minHeight: 36 } }} aria-pressed={active}
                  onClick={() => onLocaleChange(code)}>
                  {LOCALES.find((item) => item.code === code)?.label ?? code}
                </Button>
              );
            })}
          </div>
        )}
        <div className={classes.timeline}>
          <input type="range" aria-label={t('ui.audio.seek', 'Tua âm thanh')} min="0" max={duration ?? 0} step="1" value={currentTime}
            aria-valuetext={`${formatAudioTime(currentTime)} / ${duration === null ? '--:--' : formatAudioTime(duration)}`}
            disabled={!source || isError || duration === null} className={classes.seek}
            style={{ '--fill': `${duration ? currentTime / duration * 100 : 0}%` } as CSSProperties}
            onChange={event => handleSeek(Number(event.currentTarget.value))} />
          <Group justify="space-between" className={classes.times}>
            <span aria-label={t('ui.audio.current-time', 'Thời gian hiện tại')}>{formatAudioTime(currentTime)}</span>
            <span aria-label={t('ui.audio.duration', 'Tổng thời lượng')}>{duration === null ? '--:--' : formatAudioTime(duration)}</span>
          </Group>
        </div>
        <div className={classes.controls}>
          <Group gap="xs" className={classes.playback}>
            <Button
              className={classes.play}
              styles={{ root: { minHeight: 44 } }}
              leftSection={isPlaying ? <IconPlayerPause size={18} aria-hidden="true" /> : <IconPlayerPlay size={18} aria-hidden="true" />}
              onClick={isPlaying ? handlePause : () => void handlePlay()}
              disabled={!source}
            >
              {buttonLabel}
            </Button>
            <Button variant="default" className={classes.stop} styles={{ root: { minHeight: 44 } }} onClick={handleStop} disabled={!source}>{t('ui.audio.stop', 'Dừng')}</Button>
          </Group>
          <div className={classes.volume}>
            <ActionIcon variant="subtle" color="gray" size={44} disabled={!source} onClick={handleToggleMute}
              aria-label={isSilent ? t('ui.audio.unmute', 'Bật tiếng') : t('ui.audio.mute', 'Tắt tiếng')} aria-pressed={isSilent}
              aria-controls={volumeId} className={classes.muteButton}>
              <VolumeIcon size={20} aria-hidden="true" />
            </ActionIcon>
            <input id={volumeId} type="range" min="0" max="1" step="0.1" value={isSilent ? 0 : volume} disabled={!source}
              aria-label={t('ui.audio.volume', 'Âm lượng')} aria-valuetext={isSilent ? t('ui.audio.muted', 'Đã tắt tiếng') : `${Math.round(volume * 100)}%`}
              style={{ '--fill': `${(isSilent ? 0 : volume) * 100}%` } as CSSProperties}
              onChange={event => handleVolumeChange(Number(event.currentTarget.value))} />
          </div>
        </div>
        {source && subtitleUrl && <div className={classes.captions}>
          <div className={classes.captionHeader}>
            <Text size="sm" fw={500}>{t('ui.audio.subtitles', 'Phụ đề WebVTT')}</Text>
            <Button variant="subtle" size="compact-sm" styles={{ root: { minHeight: 44 } }} aria-pressed={captionsEnabled}
              onClick={() => setCaptionsEnabled(enabled => !enabled)}>{captionsEnabled ? t('ui.audio.subtitles-off', 'Tắt phụ đề') : t('ui.audio.subtitles-on', 'Bật phụ đề')}</Button>
          </div>
          {subtitleFailed ? <Text role="alert" size="sm">{t('ui.audio.subtitles-failed', 'Không tải được phụ đề. Bạn vẫn có thể đọc bản thuyết minh.')}</Text>
            : captionsEnabled && caption.trim() && <Text component="p" aria-label={t('ui.audio.caption-aria', 'Phụ đề hiện tại')} className={classes.cue}>{caption}</Text>}
        </div>}
      </Stack>
    </Paper>
  );
}

export function AudioPlayer({ src, label, subtitleUrl, locale = 'vi', availableLocales, onLocaleChange }: AudioPlayerProps) {
  const t = usePublicT();
  const source = src?.trim() || null;
  return (
    <AudioPlayerInstance
      key={JSON.stringify([source, subtitleUrl, locale])}
      source={source}
      label={label ?? t('ui.audio.default-label', 'Thuyết minh audio')}
      subtitleUrl={subtitleUrl}
      locale={locale}
      availableLocales={availableLocales}
      onLocaleChange={onLocaleChange}
    />
  );
}
