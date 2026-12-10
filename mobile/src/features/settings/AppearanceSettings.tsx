
import { Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/theme/ThemeProvider';
import { SettingsSection } from './SettingsSection';

function SystemStatus({ status, caption, label }: { status: string; caption: string; label?: string }) {
  const theme = useCatalogueTheme();
  return (
    <View style={{ gap: 4 }}>
      {label ? <Text style={{ color: theme.ink, fontSize: 16 }}>{label}</Text> : null}
      <Text style={{ color: theme.ink, fontSize: 16, fontWeight: '700' }}>{status}</Text>
      <Text style={{ color: theme.muted, fontSize: 14 }}>{caption}</Text>
    </View>
  );
}

export function AppearanceSettings() {
  const t = useT();
  const dark = useTheme().scheme === 'dark';
  const reduced = useReducedMotion();
  const system = t('ui.mobile.settings.system', 'Theo hệ thống');

  return (
    <>
      <SettingsSection title={t('ui.mobile.settings.appearance', 'Giao diện')} icon={dark ? 'moon-outline' : 'sunny-outline'}>
        <SystemStatus
          status={dark ? t('ui.mobile.settings.dark', 'Tối') : t('ui.mobile.settings.light', 'Sáng')}
          caption={system}
        />
      </SettingsSection>
      <SettingsSection title={t('ui.mobile.settings.accessibility', 'Trợ năng')} icon="accessibility-outline">
        <SystemStatus
          status={reduced ? t('ui.mobile.settings.motion.on', 'Bật') : t('ui.mobile.settings.motion.off', 'Tắt')}
          caption={system}
          label={t('ui.mobile.settings.motion', 'Giảm chuyển động')}
        />
      </SettingsSection>
    </>
  );
}
