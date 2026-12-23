import { IconLogout, IconSettings, IconSearch, IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand, IconArrowUpRight } from '@tabler/icons-react';
import {
  AppShell, Avatar, Badge, Box, Burger, Group, Indicator, Kbd, Menu, NavLink,
  ScrollArea, Text, Tooltip, UnstyledButton, useComputedColorScheme, useMantineColorScheme,
} from '@mantine/core';
import '@/app/mantine-styles-admin';
import { IconMoonStars, IconSun } from '@tabler/icons-react';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import { useQuery } from '@tanstack/react-query';
import { Suspense, useState } from 'react';
import { Link, NavLink as RouterNavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/core/auth/use-auth';
import { ApiException } from '@/core/api/api-error';
import { notify, PageLoader } from '@/shared/components/feedback';
import { ADMIN_NAV, type NavItem } from '@/layouts/adminNav';
import { CommandPalette } from '@/components/cms/CommandPalette';
import { NotificationCenter } from '@/components/cms/NotificationCenter';
import { statsService } from '@/services/stats.service';
import auraMark from '@/assets/aura-mark.svg';
import classes from './AdminLayout.module.css';

export function AdminLayout() {
  const [opened, { toggle, close }] = useDisclosure();
  const [collapsed, setCollapsed] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 48em)', false);
  const iconRail = isDesktop && collapsed;
  const [palette, setPalette] = useState(false);
  const { user, logout, hasAnyPermission, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { setColorScheme } = useMantineColorScheme();
  const scheme = useComputedColorScheme('light', { getInitialValueInEffect: true });

  const { data: overview } = useQuery({ queryKey: ['stats', 'overview'], queryFn: () => statsService.overview() });
  const badgeOf = (item: NavItem): number | undefined =>
    item.badgeKey === 'inReview' ? overview?.revisions.inReview
    : item.badgeKey === 'reportsOpen' ? overview?.reports.open : undefined;

  const canSee = (item: NavItem) => {
    const matchesAny = !item.anyOf?.length || hasAnyPermission(item.anyOf);
    const matchesAll = !item.allOf?.length || item.allOf.every(hasPermission);
    return matchesAny && matchesAll;
  };
  const visibleItems = ADMIN_NAV.flatMap((g) => g.items).filter(canSee);
  const isCurrentNav = (item: NavItem) => location.pathname === item.to
    || (item.to !== '/admin' && location.pathname.startsWith(`${item.to}/`));
  const pageName = visibleItems.find(isCurrentNav)?.label
    ?? (location.pathname.startsWith('/admin/settings') ? 'Cài đặt' : 'Quản trị');

  const handleLogout = async () => {
    try {
      await logout();
      notify.success('Đã đăng xuất khỏi CMS');
    } catch (error) {
      const message = error instanceof ApiException ? error.message : 'Không hoàn tất được đăng xuất trên máy chủ';
      notify.error(message);
    } finally {
      navigate('/admin/login', { replace: true });
    }
  };

  return (
    <AppShell
      className={classes.workspace}
      layout="alt"
      header={{ height: 72 }}
      navbar={{ width: iconRail ? 76 : 248, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding={{ base: 'sm', md: 'xl' }}
    >
      <AppShell.Header className={classes.header}>
        <Group h="100%" px={{ base: 12, md: 26 }} justify="space-between" wrap="nowrap" gap="xs">
          <Group gap="xs" wrap="nowrap">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm"
              aria-label={opened ? 'Đóng điều hướng quản trị' : 'Mở điều hướng quản trị'}
              aria-expanded={opened} aria-controls="admin-navigation" />
            <Tooltip label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}>
              <UnstyledButton className={classes.iconButton} visibleFrom="sm" onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'} aria-pressed={collapsed}>
                {collapsed ? <IconLayoutSidebarLeftExpand size={22} stroke={1.6} /> : <IconLayoutSidebarLeftCollapse size={22} stroke={1.6} />}
              </UnstyledButton>
            </Tooltip>
            <Text className={classes.currentPage}>{pageName}</Text>
          </Group>

          <Group gap="xs" wrap="nowrap">
            <UnstyledButton onClick={() => setPalette(true)} aria-label="Tìm nhanh (Ctrl K)"
              className={classes.search}>
              <IconSearch size={16} />
              <Text size="sm" visibleFrom="md">Tìm nhanh</Text>
              <Kbd visibleFrom="md" size="xs">Ctrl K</Kbd>
            </UnstyledButton>
            <NotificationCenter />
            <Tooltip label={scheme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}>
              <UnstyledButton className={classes.iconButton} onClick={() => setColorScheme(scheme === 'dark' ? 'light' : 'dark')}
                aria-label={scheme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}>
                {scheme === 'dark' ? <IconSun size={20} stroke={1.6} /> : <IconMoonStars size={20} stroke={1.6} />}
              </UnstyledButton>
            </Tooltip>
            <Menu position="bottom-end" withArrow returnFocus>
              <Menu.Target>
                <UnstyledButton className={classes.account} aria-label={`Tài khoản ${user?.displayName ?? 'Admin'}`}>
                  <Group gap="xs">
                    <Avatar color="aura" radius="xl" size={32}>{user?.displayName?.charAt(0)?.toUpperCase() ?? 'A'}</Avatar>
                    <Box visibleFrom="sm">
                      <Text size="sm" fw={600}>{user?.displayName ?? 'Admin'}</Text>
                      <Text size="xs" c="dimmed">{user?.roles?.join(', ')}</Text>
                    </Box>
                  </Group>
                </UnstyledButton>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item leftSection={<IconSettings size={16} />} onClick={() => navigate('/admin/settings/profile')}>
                  Cài đặt
                </Menu.Item>
                <Menu.Item leftSection={<IconLogout size={16} />} onClick={handleLogout}>Đăng xuất</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar id="admin-navigation" className={classes.rail} data-opened={opened} aria-label="Điều hướng quản trị">
        <div className={classes.railBrand} data-collapsed={iconRail}>
          <span className={classes.mark}><img src={auraMark} width="25" height="25" alt="" /></span>
          {!iconRail && <div><strong>Aura Museum</strong><small>Quản trị bảo tàng</small></div>}
        </div>
        <AppShell.Section grow component={ScrollArea} className={classes.links}>
          {ADMIN_NAV.map((group) => {
            const visible = group.items.filter(canSee);
            if (visible.length === 0) return null;
            return (
              <Box key={group.section} className={classes.linkGroup}>
                {iconRail
                  ? <div className={classes.linkDivider} />
                  : <Text className={classes.linkLabel}>{group.section}</Text>}
                {visible.map((item) => {
                  const badge = badgeOf(item);
                  const isActive = isCurrentNav(item);
                  if (iconRail) {
                    return (
                      <Tooltip key={item.to} label={item.label} position="right" withArrow>
                        <NavLink component={RouterNavLink} to={item.to} end={item.to === '/admin'} active={isActive}
                          aria-label={item.label} className={`${classes.navLink} ${classes.navIconLink}`} onClick={close}
                          leftSection={
                            <Indicator color="red" size={8} disabled={!badge} offset={2}>
                              <item.icon size={20} stroke={1.6} />
                            </Indicator>
                          } />
                      </Tooltip>
                    );
                  }
                  return (
                    <NavLink key={item.to} component={RouterNavLink} to={item.to} end={item.to === '/admin'}
                      label={item.label} active={isActive} className={classes.navLink} onClick={close} leftSection={<item.icon size={18} stroke={1.6} />}
                      rightSection={badge ? <Badge size="sm" color="red" variant="filled" circle>{badge}</Badge> : undefined} />
                  );
                })}
              </Box>
            );
          })}
        </AppShell.Section>
        <Link to="/" className={classes.publicLink} aria-label="Mở trang web bảo tàng">
          <IconArrowUpRight size={18} aria-hidden="true" />
          {!iconRail && 'Xem trang web'}
        </Link>
      </AppShell.Navbar>

      <AppShell.Main className={classes.main}>
        <div className={classes.content}>
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </AppShell.Main>

      <CommandPalette items={visibleItems} opened={palette} onOpen={() => setPalette(true)} onClose={() => setPalette(false)} />
    </AppShell>
  );
}
