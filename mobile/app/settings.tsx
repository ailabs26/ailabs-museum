
import { ScrollView } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { CataloguePageHeader, CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { AboutSettings } from '@/features/settings/AboutSettings';
import { AppearanceSettings } from '@/features/settings/AppearanceSettings';
import { LanguageSettings } from '@/features/settings/LanguageSettings';
import { PreferencesSettings } from '@/features/settings/PreferencesSettings';
import { SavedShortcut } from '@/features/settings/SavedShortcut';
import { SettingsSection } from '@/features/settings/SettingsSection';
import { StorageSettings } from '@/features/settings/StorageSettings';

export default function SettingsScreen() {
  const t = useT();
  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 32 }}>
        <CataloguePageHeader testID="settings-heading" eyebrow="Aura Museum" title={t('ui.mobile.tabs.settings', 'Cài đặt')} />
        <SavedShortcut />
        <SettingsSection title={t('ui.mobile.settings.language', 'Ngôn ngữ')} icon="language-outline">
          <LanguageSettings />
        </SettingsSection>
        <PreferencesSettings />
        <AppearanceSettings />
        <SettingsSection title={t('ui.mobile.settings.storage', 'Bộ nhớ đệm')} icon="archive-outline">
          <StorageSettings />
        </SettingsSection>
        <AboutSettings />
      </ScrollView>
    </CatalogueSurface>
  );
}
