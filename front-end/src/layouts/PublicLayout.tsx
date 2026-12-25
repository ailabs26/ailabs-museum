import { Burger, Drawer, NativeSelect, type NativeSelectProps, Stack } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconArrowUp, IconCube, IconShieldLock, IconWorld } from '@tabler/icons-react';
import { Suspense, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { PublicLocaleProvider, usePublicLocale } from '@/core/i18n/public-locale';
import { MuseumProvider } from '@/contexts/MuseumContext';
import { useGuidedTour } from '@/hooks/useGuidedTour';
import { guidedTour3dPath } from '@/helpers/guidedTour2dNavigation';
import { useScrolled } from '@/hooks/useScrolled';
import { LOCALES } from '@/services/translations.service';
import { PageLoader } from '@/shared/components/feedback/PageLoader';
import { ThemeToggle } from '@/shared/components/layout/ThemeToggle';
import '@/styles/vitrine.css';
import { FooterGallery } from './FooterGallery';
import { NewsletterSignup } from './NewsletterSignup';
import { AskAssistant } from './AskAssistant';
import classes from './PublicLayout.module.css';
import { usePageDescription } from '@/hooks/usePageTitle';
import { useScrollReveal } from '@/shared/motion/useScrollReveal';
import { BrandMark } from '@/shared/components/layout/BrandMark';
import { glideToTop, jumpTo, useSmoothScroll } from '@/shared/motion/useSmoothScroll';
import { CustomCursor } from '@/shared/motion/CustomCursor';

const NAV = [
  { to: '/', key: 'ui.nav.home', label: 'Trang chủ', end: true },
  { to: '/collection', key: 'ui.nav.collection', label: 'Bộ sưu tập', end: false },
  { to: '/tour', key: 'ui.nav.tour', label: 'Tham quan 3D', end: false },
  { to: '/posts', key: 'ui.nav.posts', label: 'Bài viết', end: false },
];

/** Ô chọn ngôn ngữ dạng native: dùng được bàn phím và trình đọc màn hình sẵn. */
function LanguageSelect(props: Pick<NativeSelectProps, 'visibleFrom' | 'leftSection'>) {
  const { locale, setLocale, t } = usePublicLocale();
  return (
    <NativeSelect {...props} className={classes.languageSelect} size="xs" aria-label={t('ui.language.label', 'Ngôn ngữ')} value={locale}
      onChange={(event) => setLocale(event.currentTarget.value)}
      data={LOCALES.map((item) => ({ value: item.code, label: item.label }))} />
  );
}

const scrollToTop = () => jumpTo(0);

/** Nút mũi tên nổi: cuộn lên và đưa focus về nội dung chính, để phím Tab đi tiếp từ đầu trang. */
const backToTop = () => {
  glideToTop();
  document.getElementById('public-content')?.focus({ preventScroll: true });
};

/**
 * Sang trang khác thì bắt đầu từ đỉnh. Back/Forward giữ vị trí cũ do trình duyệt trả lại;
 * chỉ đổi tham số (chọn phòng, bộ lọc) thì không cuộn.
 */
function useScrollTopOnNavigate(pathname: string) {
  const navigationType = useNavigationType();
  const previous = useRef(pathname);
  useLayoutEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (navigationType !== 'POP') scrollToTop();
  }, [pathname, navigationType]);
}

/** Khung trang cho phần client công khai (trang chủ, collection, chi tiết, tour). */
export function PublicLayout() {
  return <PublicLocaleProvider><MuseumProvider><PublicLayoutContent /></MuseumProvider></PublicLocaleProvider>;
}

function PublicLayoutContent() {
  const { t } = usePublicLocale();
  const guided = useGuidedTour();
  const location = useLocation();
  useScrollTopOnNavigate(location.pathname);
  useScrollReveal();
  useSmoothScroll();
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
  const farDown = useScrolled(400);
  // Trang chủ và trang hiện vật: header trong suốt nằm đè lên ảnh, chuyển sang kính mờ khi bắt đầu cuộn.
  const isHome = location.pathname === '/';
  const headerState = isHome && !scrolled ? classes.headerOverlay : scrolled ? classes.headerScrolled : '';

  const handleFooterTurn = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    event.currentTarget.dataset.turned = 'true';
    event.currentTarget.style.setProperty('--turn', `${(0.5 - (event.clientX - left) / width) * 64}deg`);
  };

  return (
    <div data-scrolled={scrolled || undefined} className={`${classes.layout} ${isHome ? classes.layoutHome : ''}`}>
      <CustomCursor />
      <a className={classes.skipLink} href="#public-content">{t('ui.skip-link', 'Đến nội dung chính')}</a>
      <header className={`${classes.header} ${headerState}`} data-vitrine>
        <div className={classes.headerInner}>
          <nav aria-label={t('ui.nav.main-aria', 'Điều hướng chính')} className={classes.navigation}>
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to === '/tour' ? tour3dHref : item.to} end={item.end}
                onClick={item.to === '/tour' ? handleEnter3d : undefined} className={classes.navLink}>{t(item.key, item.label)}</NavLink>
            ))}
          </nav>

          <Link to="/" className={classes.brand} aria-label={t('ui.brand.home-aria', 'Aura Museum — Trang chủ')}>
            <BrandMark className={classes.brandMark} />
            <span>Aura <em>Museum</em></span>
          </Link>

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
        </div>
      </header>

      <Drawer id="public-navigation-drawer" opened={drawer} onClose={close} position="right" size="min(100vw, 560px)"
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
            <div className={classes.drawerSettings}>
              <LanguageSelect leftSection={<IconWorld size={20} stroke={1.5} aria-hidden="true" />} />
              <ThemeToggle className={classes.drawerThemeToggle} />
            </div>
          </Stack>
        </nav>
      </Drawer>

      <main id="public-content" tabIndex={-1} className={classes.main}>
        {/* Trang khách lazy: chỉ vùng nội dung chờ chunk, header/footer giữ nguyên. */}
        <Suspense fallback={<PageLoader label={t('ui.page.loading', 'Đang tải trang')} />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className={classes.footer} data-vitrine onPointerMove={handleFooterTurn}>
        <FooterGallery />
        {/* Tên bảo tàng khổ lớn chỉ để trang trí; tên đọc được đã có ở đầu trang. */}
        <p className={classes.wordmark} aria-hidden="true">Aura <em>Museum</em></p>
        <nav aria-label={t('ui.footer.explore', 'Khám phá')} className={classes.footerLinks}>
          {/* Bấm vào đúng trang đang xem thì đường dẫn không đổi, nên tự cuộn lên. */}
          <Link to="/" onClick={isHome ? scrollToTop : undefined}>{t('ui.nav.home', 'Trang chủ')}</Link>
          <Link to="/collection" onClick={location.pathname === '/collection' ? scrollToTop : undefined}>{t('ui.footer.collection', 'Bộ sưu tập 2D')}</Link>
          <Link to="/tour" onClick={is3dRoute ? scrollToTop : undefined}>{t('ui.footer.tour', 'Tham quan 3D WebXR')}</Link>
          <Link to="/posts">{t('ui.nav.posts', 'Bài viết')}</Link>
        </nav>
        <NewsletterSignup />
        <div className={classes.footerBottom}>
          <small>{t('ui.footer.copyright', '© 2026 Aura Museum · Dự án bảo tàng số · Nhóm ailabs26')}</small>
          <nav aria-label={t('ui.footer.system', 'Hệ thống')} className={classes.systemLinks}>
            <Link to="/privacy" className={classes.adminLink}>{t('ui.privacy.title', 'Chính sách riêng tư')}</Link>
            <Link to="/admin" className={classes.adminLink}>
              <IconShieldLock size={16} aria-hidden="true" /> {t('ui.footer.admin', 'Cổng Quản trị viên')}
            </Link>
          </nav>
        </div>
      </footer>
      <button type="button" className={classes.backToTop} data-visible={farDown || undefined} onClick={backToTop}
        aria-label={t('ui.footer.back-to-top', 'Lên đầu trang')} title={t('ui.footer.back-to-top', 'Lên đầu trang')}>
        <IconArrowUp size={22} stroke={1.75} aria-hidden="true" />
      </button>
      {/* Trợ lý AI: ẩn ở tour 3D để không che khung WebXR. */}
      {!is3dRoute && <AskAssistant />}
    </div>
  );
}
