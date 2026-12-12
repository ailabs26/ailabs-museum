
import { ScrollView } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueHero, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { AboutSettings } from '@/features/settings/AboutSettings';
import { AppearanceSettings } from '@/features/settings/AppearanceSettings';
import { LanguageSettings } from '@/features/settings/LanguageSettings';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { StorageSettings } from '@/features/settings/StorageSettings';

export default function SettingsScreen() {
  const t = useT();
  return (
    <CatalogueSurface edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 20 }}>
        <CatalogueHero testID="settings-heading" title={t('ui.mobile.tabs.settings', 'Cài đặt')} />
        <SettingsSection title={t('ui.mobile.settings.language', 'Ngôn ngữ')} icon="language-outline">
          <LanguageSettings />
        </SettingsSection>
        <AppearanceSettings />
        <SettingsSection title={t('ui.mobile.settings.storage', 'Bộ nhớ đệm')} icon="archive-outline">
          <StorageSettings />
        </SettingsSection>
        <AboutSettings />
      </ScrollView>
    </CatalogueSurface>
  );
}
