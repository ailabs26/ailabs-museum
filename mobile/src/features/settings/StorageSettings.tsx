
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import { formatNumber } from '@/core/i18n/format';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { formatStorageBytes } from './formatStorageBytes';
import {
  STORAGE_GROUPS, clearStorage, countCatalogue, getMediaUsage, type MediaUsage, type StorageGroup,
} from './storage-usage';

type Target = StorageGroup | 'all';
type ClearResult = { target: Target; failedGroups: StorageGroup[] };

function StorageAction({ label, accessibilityLabel, destructive = false, disabled, onPress }: {
  label: string;
  accessibilityLabel?: string;
  destructive?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useCatalogueTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: 10,
        paddingVertical: 8, borderRadius: 10, borderWidth: 2,
        borderColor: focused ? theme.focus : 'transparent', opacity: disabled ? 0.55 : 1,
      }}
    >
      <Text style={{ color: destructive ? theme.error : theme.action, fontSize: 16, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function StorageSettings() {
  const theme = useCatalogueTheme();
  const { locale, t } = useI18n();
  const client = useQueryClient();
  const [media, setMedia] = useState<MediaUsage | null>(null);
  const catalogue = useSyncExternalStore(
    useCallback((onChange) => client.getQueryCache().subscribe(onChange), [client]),
    () => countCatalogue(client),
  );
  const [confirming, setConfirming] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ClearResult | null>(null);
  const focused = useRef(false);
  const mounted = useRef(true);
  const pending = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    const usage = await getMediaUsage().catch(() => null);
    if (focused.current && request === generation.current) setMedia(usage);
  }, []);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    void refresh();
    return () => {
      focused.current = false;
      generation.current++;
      setConfirming(null);
    };
  }, [refresh]));

  const clear = async (target: Target) => {
    if (!focused.current || pending.current) return;
    pending.current = true;
    generation.current++;
    setBusy(true);
    setConfirming(null);
    setResult(null);

    const groups = target === 'all' ? STORAGE_GROUPS : [target];
    const settled = await Promise.allSettled(groups.map((group) => clearStorage(group, client)));
    const failedGroups = groups.filter((_, index) => settled[index]?.status === 'rejected');
    pending.current = false;
    if (!mounted.current) return;
    setResult({ target, failedGroups });
    setBusy(false);
    if (focused.current) void refresh();
  };

  const labels: Record<Target, string> = {
    models: t('ui.mobile.settings.storage.models', 'Mô hình 3D'),
    audio: t('ui.mobile.settings.storage.audio', 'Thuyết minh âm thanh'),
    images: t('ui.mobile.settings.storage.images', 'Hình ảnh'),
    catalogue: t('ui.mobile.settings.storage.catalogue', 'Nội dung xem offline'),
    all: t('ui.mobile.settings.storage.all', 'tất cả'),
  };
  const unmeasured = t('ui.mobile.settings.storage.unmeasured', 'Không đo được');
  const details: Record<StorageGroup, string> = {
    models: media ? formatStorageBytes(media.models, locale) : unmeasured,
    audio: media ? formatStorageBytes(media.audio, locale) : unmeasured,
    images: unmeasured,
    catalogue: t('ui.mobile.settings.storage.count', '{count} mục', { count: formatNumber(catalogue, locale) }),
  };

  function actions(target: Target) {
    const params = { target: labels[target] };
    if (confirming === target) {
      return (
        <View style={{ alignItems: 'flex-start' }}>
          <Text style={{ color: theme.ink, fontSize: 16 }}>
            {t('ui.mobile.settings.storage.prompt', 'Bạn muốn xóa {target}?', params)}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <StorageAction
              label={t('ui.common.cancel', 'Hủy')}
              accessibilityLabel={t('ui.mobile.settings.storage.cancel-target', 'Hủy xóa {target}', params)}
              disabled={busy}
              onPress={() => setConfirming(null)}
            />
            <StorageAction
              label={t('ui.mobile.settings.storage.confirm', 'Xác nhận')}
              accessibilityLabel={t('ui.mobile.settings.storage.confirm-target', 'Xác nhận xóa {target}', params)}
              disabled={busy}
              destructive
              onPress={() => void clear(target)}
            />
          </View>
        </View>
      );
    }
    const name = t('ui.mobile.settings.storage.clear-target', 'Xóa {target}', params);
    return (
      <StorageAction
        label={target === 'all' ? name : t('ui.mobile.settings.storage.clear', 'Xóa')}
        accessibilityLabel={name}
        destructive
        disabled={busy}
        onPress={() => setConfirming(target)}
      />
    );
  }

  return (
    <View style={{ alignItems: 'flex-start', gap: 10 }}>
      {STORAGE_GROUPS.map((group) => (
        <View key={group} style={{
          alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap',
          alignItems: 'center', justifyContent: 'space-between', gap: 4,
          borderBottomColor: theme.border, borderBottomWidth: 1, paddingBottom: 8,
        }}>
          <View style={{ flexBasis: 160, flexGrow: 1, flexShrink: 1, gap: 4 }}>
            <Text style={{ color: theme.ink, fontSize: 16 }}>{labels[group]}</Text>
            <Text style={{ color: theme.muted, fontSize: 14 }}>{details[group]}</Text>
          </View>
          {actions(group)}
        </View>
      ))}
      {actions('all')}
      {busy ? (
        <Text accessibilityLiveRegion="polite" style={{ color: theme.muted }}>
          {t('ui.mobile.settings.storage.clearing', 'Đang xóa bộ nhớ đệm…')}
        </Text>
      ) : null}
      {result ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
          style={{ color: result.failedGroups.length ? theme.error : theme.ink, fontSize: 16 }}>
          {result.failedGroups.length
            ? t('ui.mobile.settings.storage.failure', 'Không xóa được: {groups}.', {
                groups: result.failedGroups.map((group) => labels[group]).join(', '),
              })
            : t('ui.mobile.settings.storage.success', 'Đã xóa {target}.', { target: labels[result.target] })}
        </Text>
      ) : null}
    </View>
  );
}
