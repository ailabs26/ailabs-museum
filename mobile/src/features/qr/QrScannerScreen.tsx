import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { ApiException } from '@/core/api/api-error';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { CataloguePageHeader } from '@/features/catalogue/CatalogueSurface';
import { fetchExhibitLocation, type ExhibitLocation } from '@/features/navigation/exhibit-location-api';
import { parseExhibitQr } from './parseExhibitQr';

type ScanStatus =
  | { kind: 'idle' }
  | { kind: 'resolving' }
  | { kind: 'error'; reason: 'invalid' | 'not-found' | 'failed' };

/**
 * Quét mã QR hiện vật (Phase 6): khung ngắm 4 góc màu đồng, đèn flash, xử lý quyền camera và tra cứu vị
 * trí hiện vật. Web và máy không có camera chỉ hiện ô nhập mã thủ công (cũng dùng được khi test simulator).
 */
export function QrScannerScreen({
  lookup = fetchExhibitLocation,
  cameraSupported = Platform.OS !== 'web',
}: {
  lookup?: (exhibitId: string) => Promise<ExhibitLocation>;
  cameraSupported?: boolean;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const router = useRouter();
  const [status, setStatus] = useState<ScanStatus>({ kind: 'idle' });
  const [code, setCode] = useState('');
  const [torch, setTorch] = useState(false);
  const busy = useRef(false);

  const openExhibit = (exhibitId: string, slug: string) =>
    router.replace({ pathname: '/exhibit/[exhibitId]', params: { exhibitId, slug } });

  const handle = async (raw: string) => {
    if (busy.current) return;
    const target = parseExhibitQr(raw);
    if (target.kind === 'invalid') {
      busy.current = true;
      setStatus({ kind: 'error', reason: 'invalid' });
      return;
    }
    if (target.kind === 'post') {
      busy.current = true;
      router.replace({ pathname: '/posts/[slug]', params: { slug: target.slug } });
      return;
    }
    if (target.kind === 'room') {
      busy.current = true;
      router.replace({
        pathname: '/room/[slug]',
        params: target.exhibitId ? { slug: target.slug, exhibitId: target.exhibitId } : { slug: target.slug },
      });
      return;
    }
    if (target.roomSlug) {
      busy.current = true;
      openExhibit(target.exhibitId, target.roomSlug);
      return;
    }
    busy.current = true;
    setStatus({ kind: 'resolving' });
    try {
      const location = await lookup(target.exhibitId);
      openExhibit(location.exhibitId, location.roomSlug);
    } catch (error) {
      const notFound = error instanceof ApiException && error.status === 404;
      setStatus({ kind: 'error', reason: notFound ? 'not-found' : 'failed' });
    }
  };

  const rescan = () => {
    busy.current = false;
    setStatus({ kind: 'idle' });
  };

  const submitManual = () => {
    // Ô nhập luôn được thử lại ngay, kể cả khi lần quét trước đang báo lỗi.
    if (status.kind === 'resolving') return;
    busy.current = false;
    void handle(code);
  };

  const message = status.kind === 'error' ? {
    invalid: t('ui.mobile.scan.invalid', 'Mã này không phải mã hiện vật của Aura Museum.'),
    'not-found': t('ui.mobile.scan.not-found', 'Không tìm thấy hiện vật cho mã này.'),
    failed: t('ui.mobile.scan.failed', 'Không tra cứu được hiện vật. Kiểm tra kết nối rồi thử lại.'),
  }[status.reason] : null;

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <CataloguePageHeader
        testID="scan-heading"
        eyebrow={t('ui.mobile.scan.eyebrow', 'Đồng hành tại bảo tàng')}
        title={t('ui.mobile.scan.title', 'Quét mã hiện vật')}
        description={t('ui.mobile.scan.hint', 'Hướng camera vào mã QR trên bảng thông tin cạnh hiện vật.')}
      />

      {cameraSupported ? (
        <CameraPanel
          paused={status.kind !== 'idle'}
          torch={torch}
          onToggleTorch={() => setTorch((value) => !value)}
          onScanned={({ data }: BarcodeScanningResult) => void handle(data)}
        />
      ) : (
        <Text testID="scan-web-note" style={[styles.note, { color: theme.muted }]}>
          {t('ui.mobile.scan.web-note', 'Trình duyệt này không quét được mã QR. Hãy nhập mã hiện vật bên dưới.')}
        </Text>
      )}

      {status.kind === 'resolving' ? (
        <View style={styles.status} accessibilityLiveRegion="polite">
          <ActivityIndicator color={theme.bronze} />
          <Text style={[styles.note, { color: theme.ink }]}>
            {t('ui.mobile.scan.resolving', 'Đang tìm hiện vật…')}
          </Text>
        </View>
      ) : null}

      {message ? (
        <View style={[styles.error, { borderColor: theme.error }]}>
          <Text accessibilityRole="alert" style={[styles.note, { color: theme.error }]}>{message}</Text>
          {cameraSupported ? (
            <EditorialButton testID="scan-retry" variant="outline" size="compact" iconLeft="scan-outline"
              label={t('ui.mobile.scan.rescan', 'Quét lại')} onPress={rescan} />
          ) : null}
        </View>
      ) : null}

      <View style={[styles.manual, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
        <Text style={[styles.manualTitle, theme.type.title, { color: theme.ink }]}>
          {t('ui.mobile.scan.manual-title', 'Nhập mã thủ công')}
        </Text>
        <TextInput
          testID="scan-manual-input"
          value={code}
          onChangeText={setCode}
          onSubmitEditing={submitManual}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          accessibilityLabel={t('ui.mobile.scan.manual-label', 'Mã hiện vật hoặc liên kết')}
          placeholder={t('ui.mobile.scan.manual-label', 'Mã hiện vật hoặc liên kết')}
          placeholderTextColor={theme.muted}
          style={[styles.input, theme.type.body, { color: theme.ink, borderColor: theme.border, backgroundColor: theme.background }]}
        />
        <EditorialButton testID="scan-manual-submit" variant="primary"
          label={t('ui.mobile.scan.manual-submit', 'Mở hiện vật')}
          disabled={!code.trim() || status.kind === 'resolving'} onPress={submitManual} />
      </View>
    </ScrollView>
  );
}

function CameraPanel({ paused, torch, onToggleTorch, onScanned }: {
  paused: boolean;
  torch: boolean;
  onToggleTorch: () => void;
  onScanned: (result: BarcodeScanningResult) => void;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) {
    return (
      <View style={[styles.cameraBox, styles.centered, { backgroundColor: theme.charcoal }]}>
        <ActivityIndicator color={theme.champagne} />
        <Text style={[styles.note, { color: theme.onCharcoal }]}>
          {t('ui.mobile.scan.permission-checking', 'Đang kiểm tra quyền camera…')}
        </Text>
      </View>
    );
  }

  if (!permission.granted) {
    const blocked = !permission.canAskAgain;
    return (
      <View testID="scan-permission" style={[styles.cameraBox, styles.centered, { backgroundColor: theme.charcoal }]}>
        <VisitorIcon name="scan-outline" color={theme.champagne} size={32} />
        <Text style={[styles.note, styles.centerText, { color: theme.onCharcoal }]}>
          {blocked
            ? t('ui.mobile.scan.permission-blocked', 'Quyền camera đang bị tắt. Bật lại trong Cài đặt để quét mã.')
            : t('ui.mobile.scan.permission-needed', 'Cho phép dùng camera để quét mã QR hiện vật.')}
        </Text>
        {blocked ? (
          <EditorialButton testID="scan-open-settings" variant="champagne" size="compact"
            label={t('ui.mobile.scan.open-settings', 'Mở Cài đặt')} onPress={() => void Linking.openSettings()} />
        ) : (
          <EditorialButton testID="scan-allow-camera" variant="champagne" size="compact"
            label={t('ui.mobile.scan.allow-camera', 'Cho phép camera')} onPress={() => void requestPermission()} />
        )}
      </View>
    );
  }

  return (
    <View style={[styles.cameraBox, { backgroundColor: theme.charcoal }]}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={paused ? undefined : onScanned}
        accessibilityLabel={t('ui.mobile.scan.camera', 'Khung camera quét mã QR')}
      />
      <View pointerEvents="none" style={styles.frame}>
        {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
          <View key={corner} testID={`scan-corner-${corner}`}
            style={[styles.corner, cornerStyles[corner], { borderColor: theme.bronze }]} />
        ))}
      </View>
      <Pressable
        testID="scan-torch"
        accessibilityRole="switch"
        accessibilityState={{ checked: torch }}
        accessibilityLabel={t('ui.mobile.scan.torch', 'Đèn flash')}
        onPress={onToggleTorch}
        style={[styles.torch, { backgroundColor: theme.glassOnDarkBorder }]}
      >
        <VisitorIcon name={torch ? 'flash' : 'flash-outline'} color={theme.onCharcoal} size={22} />
      </Pressable>
    </View>
  );
}

const CORNER = 28;
const cornerStyles = StyleSheet.create({
  tl: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 12 },
  tr: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 12 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 12 },
  br: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 12 },
});

const styles = StyleSheet.create({
  page: { gap: 20, padding: 16, paddingBottom: 40 },
  cameraBox: { aspectRatio: 1, width: '100%', maxWidth: 480, alignSelf: 'center', borderRadius: 4, overflow: 'hidden' },
  centered: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  centerText: { textAlign: 'center' },
  frame: { position: 'absolute', top: '18%', left: '18%', right: '18%', bottom: '18%' },
  corner: { position: 'absolute', width: CORNER, height: CORNER },
  torch: { position: 'absolute', right: 14, bottom: 14, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 15, lineHeight: 22 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  error: { gap: 12, borderWidth: 1, borderRadius: 4, padding: 14, alignItems: 'flex-start' },
  manual: { gap: 12, borderWidth: 1, borderRadius: 4, padding: 16 },
  manualTitle: { fontSize: 18, lineHeight: 24 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 4, paddingHorizontal: 14, fontSize: 16 },
});
