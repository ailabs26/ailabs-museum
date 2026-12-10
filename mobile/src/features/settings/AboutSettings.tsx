
import Constants from 'expo-constants';
import { Text } from 'react-native';
import { appConfig } from '@/config/env';
import { useT } from '@/core/i18n/I18nProvider';
import { describeRunningUpdate } from '@/core/updates/update-info';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { SettingsSection } from './SettingsSection';

export function AboutSettings() {
  const theme = useCatalogueTheme();
  const t = useT();
  const runningUpdate = describeRunningUpdate();
  const version = Constants.expoConfig?.version?.trim() || t('ui.mobile.settings.unknown', 'Không xác định');
  return (
    <SettingsSection title={t('ui.mobile.settings.about', 'Giới thiệu')} icon="information-circle-outline">
      <Text style={{ color: theme.ink, fontSize: 16, fontWeight: '700' }}>Aura Museum</Text>
      <Text style={{ color: theme.muted, fontSize: 16 }}>
        {t('ui.mobile.settings.version', 'Phiên bản {version}', { version })}
      </Text>
      {runningUpdate ? (
        // Chuỗi kỹ thuật (channel · runtime · update ID) để QA đối chiếu OTA; chọn được để sao chép.
        <Text selectable style={{ color: theme.muted, fontSize: 14 }}>{runningUpdate}</Text>
      ) : null}
      {appConfig.appEnv === 'development' ? (
        <Text style={{ color: theme.muted, fontSize: 14 }}>
          {t('ui.mobile.settings.development', 'Môi trường phát triển')}
        </Text>
      ) : null}
    </SettingsSection>
  );
}
