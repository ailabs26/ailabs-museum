import { KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { QrScannerScreen } from '@/features/qr/QrScannerScreen';

/** Quét mã QR hiện vật (Phase 6); web dùng ô nhập mã thủ công. */
export default function ScanRoute() {
  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <QrScannerScreen />
      </KeyboardAvoidingView>
    </CatalogueSurface>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
