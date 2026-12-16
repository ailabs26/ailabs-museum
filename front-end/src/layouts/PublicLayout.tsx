import { Burger, Container, Drawer, NativeSelect, type NativeSelectProps, Stack } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconCube, IconShieldLock } from '@tabler/icons-react';
import { Suspense } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import auraMark from '@/assets/aura-mark.svg';
import { PublicLocaleProvider, usePublicLocale } from '@/core/i18n/public-locale';
import { MuseumProvider } from '@/contexts/MuseumContext';
import { useGuidedTour } from '@/hooks/useGuidedTour';
import { guidedTour3dPath } from '@/helpers/guidedTour2dNavigation';
import { useScrolled } from '@/hooks/useScrolled';
import { LOCALES } from '@/services/translations.service';
import { PageLoader } from '@/shared/components/feedback/PageLoader';
import { ThemeToggle } from '@/shared/components/layout/ThemeToggle';
import classes from './PublicLayout.module.css';
import { usePageDescription } from '@/hooks/usePageTitle';

const NAV = [
  { to: '/', key: 'ui.nav.home', label: 'Trang chủ', end: true },
  { to: '/collection', key: 'ui.nav.collection', label: 'Bộ sưu tập', end: false },
  { to: '/tour', key: 'ui.nav.tour', label: 'Tham quan 3D', end: false },
];

/** Ô chọn ngôn ngữ dạng native: dùng được bàn phím và trình đọc màn hình sẵn. */
function LanguageSelect(props: Pick<NativeSelectProps, 'visibleFrom'>) {
  const { locale, setLocale, t } = usePublicLocale();
  return (
    <NativeSelect {...props} className={classes.languageSelect} size="xs" aria-label={t('ui.language.label', 'Ngôn ngữ')} value={locale}
      onChange={(event) => setLocale(event.currentTarget.value)}
      data={LOCALES.map((item) => ({ value: item.code, label: item.label }))} />
  );
}

/** Khung trang cho phần client công khai (trang chủ, collection, chi tiết, tour). */
export function PublicLayout() {
  return <PublicLocaleProvider><MuseumProvider><PublicLayoutContent /></MuseumProvider></PublicLocaleProvider>;
}

function PublicLayoutContent() {
  const { t } = usePublicLocale();
  const guided = useGuidedTour();
  const location = useLocation();
  const [drawer, { open, close }] = useDisclosure(false);
  const is3dRoute = location.pathname === '/tour' || location.pathname === '/tour.html';
  const tour3dHref = !is3dRoute && guided.status !== 'idle' && guided.currentStep && guided.roomSlug
    ? guidedTour3dPath(guided.roomSlug, guided.currentStep.exhibitId)
    : '/tour';
  const handleEnter3d = () => {
    if (!is3dRoute && guided.status !== 'idle' && guided.currentStep && guided.roomSlug) guided.pause();
    close();
  };
  usePageDescription();
  const scrolled = useScrolled();
  // Trang chủ: header trong suốt nằm đè lên hero tối, chuyển sang kính mờ khi bắt đầu cuộn.
  const isHome = location.pathname === '/';
  const headerState = isHome && !scrolled ? classes.headerOverlay : scrolled ? classes.headerScrolled : '';

  return (
    <div className={`${classes.layout} ${isHome ? classes.layoutHome : ''}`}>
      <a className={classes.skipLink} href="#public-content">{t('ui.skip-link', 'Đến nội dung chính')}</a>
      <header className={`${classes.header} ${headerState}`}>
        <Container size={1440} className={classes.headerInner}>
          <Link to="/" className={classes.brand} aria-label={t('ui.brand.home-aria', 'Aura Museum — Trang chủ')}>
            <span className={classes.brandMark}><img src={auraMark} width="26" height="26" alt="" /></span>
            <span>Aura Museum</span>
          </Link>

          <nav aria-label={t('ui.nav.main-aria', 'Điều hướng chính')} className={classes.navigation}>
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to === '/tour' ? tour3dHref : item.to} end={item.end}
                onClick={item.to === '/tour' ? handleEnter3d : undefined} className={classes.navLink}>{t(item.key, item.label)}</NavLink>
            ))}
          </nav>

          <div className={classes.headerActions}>
            <LanguageSelect visibleFrom="md" />
            <ThemeToggle className={classes.headerThemeToggle} />
            <Link to={tour3dHref} onClick={handleEnter3d} className={classes.vrButton}
              aria-label={t('ui.cta.enter-3d', 'Vào không gian 3D')}>
              <IconCube size={18} aria-hidden="true" />
              <span>{t('ui.cta.enter-3d', 'Vào không gian 3D')}</span>
            </Link>
            <Burger id="public-navigation-trigger" opened={drawer} onClick={open} hiddenFrom="md" size="sm"
              aria-expanded={drawer} aria-controls="public-navigation-drawer"
              aria-label={t('ui.nav.open-menu', 'Mở menu điều hướng')} />
          </div>
        </Container>
      </header>

      <Drawer id="public-navigation-drawer" opened={drawer} onClose={close} position="right" size="xs"
        title={t('ui.nav.drawer-title', 'Điều hướng')} hiddenFrom="md"
        classNames={{ content: classes.drawerContent, header: classes.drawerHeader, body: classes.drawerBody,
          title: classes.drawerTitle, close: classes.drawerClose }}>
        <nav aria-label={t('ui.nav.main-aria', 'Điều hướng chính')}>
          <Stack gap="xs">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to === '/tour' ? tour3dHref : item.to} end={item.end}
                className={classes.navLink} onClick={item.to === '/tour' ? handleEnter3d : close}>
                {t(item.key, item.label)}
              </NavLink>
            ))}
            <LanguageSelect />
            <ThemeToggle className={classes.drawerThemeToggle} />
          </Stack>
        </nav>
      </Drawer>

      <main id="public-content" tabIndex={-1} className={classes.main}>
        {/* Trang khách lazy: chỉ vùng nội dung chờ chunk, header/footer giữ nguyên. */}
        <Suspense fallback={<PageLoader label={t('ui.page.loading', 'Đang tải trang')} />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className={classes.footer}>
        <Container size={1440}>
          <div className={classes.footerGrid}>
            <div className={classes.footerBrandCol}>
              <Link to="/" className={classes.footerBrand}>
                <span className={classes.brandMark}><img src={auraMark} width="24" height="24" alt="" /></span>
                Aura Museum
              </Link>
              <p className={classes.footerManifesto}>
                {t('ui.footer.manifesto', 'Bảo tồn và kể lại câu chuyện di sản bằng không gian số 3D WebXR — để mọi người, ở bất cứ đâu, đều có thể chạm tới nghệ thuật và lịch sử.')}
              </p>
            </div>

            <nav aria-label={t('ui.footer.explore', 'Khám phá')} className={classes.footerCol}>
              <p className={classes.footerColTitle}>{t('ui.footer.explore', 'Khám phá')}</p>
              <div className={classes.footerLinks}>
                <Link to="/">{t('ui.nav.home', 'Trang chủ')}</Link>
                <Link to="/collection">{t('ui.footer.collection', 'Bộ sưu tập 2D')}</Link>
                <Link to="/tour">{t('ui.footer.tour', 'Tham quan 3D WebXR')}</Link>
              </div>
            </nav>

            <nav aria-label={t('ui.footer.system', 'Hệ thống')} className={classes.footerCol}>
              <p className={classes.footerColTitle}>{t('ui.footer.system', 'Hệ thống')}</p>
              <div className={classes.footerLinks}>
                <Link to="/admin" className={classes.adminLink}>
                  <IconShieldLock size={16} aria-hidden="true" /> {t('ui.footer.admin', 'Cổng Quản trị viên')}
                </Link>
              </div>
            </nav>
          </div>
          {/* Wordmark trang trí khổ lớn ở chân trang; tên thương hiệu đã có ở liên kết phía trên. */}
          <p className={classes.footerWordmark} aria-hidden="true">Aura<em>Museum</em></p>
          <div className={classes.footerBottom}>
            <small>{t('ui.footer.copyright', '© 2026 Aura Museum · Dự án bảo tàng số · Nhóm ailabs26')}</small>
          </div>
        </Container>
      </footer>
    </div>
  );
}
