import { IconBuildingArch, IconArtboard, IconFlag, IconChecklist } from '@tabler/icons-react';
import { Alert, Badge, Button, Group, Paper, SimpleGrid, Skeleton, Text, useComputedColorScheme } from '@mantine/core';
import { IconAlertTriangle, IconServer } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { StatCard } from '@/shared/components/data';
import { BarChart, ChartCard, ComboChart, DonutChart, categorical, reportStatusColor } from '@/shared/components/charts';
import { useAuth } from '@/core/auth/use-auth';
import { statsService } from '@/services/stats.service';
import classes from './DashboardPage.module.css';
import { NewsletterCard } from './NewsletterCard';
import { PERMISSIONS } from '@/core/auth/permissions';

const REPORT_STATUS_VI: Record<string, string> = {
  open: 'Đang mở',
  in_progress: 'Đang xử lý',
  resolved: 'Đã xử lý',
  dismissed: 'Đã đóng',
};

const REVISION_STATE_VI: Record<string, string> = {
  draft: 'Nháp',
  in_review: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
};

/** Định dạng uptime (giây) sang "Xd Yh Zm". */
function formatUptime(sec: number): string {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return [d && `${d}d`, h && `${h}h`, `${m}m`].filter(Boolean).join(' ');
}

/** Dashboard tổng quan Admin CMS: số liệu thật + trạng thái hệ thống + biểu đồ. */
export function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const scheme = useComputedColorScheme('light');

  const overview = useQuery({
    queryKey: ['stats', 'overview'],
    queryFn: () => statsService.overview(),
  });
  const charts = useQuery({
    queryKey: ['stats', 'charts'],
    queryFn: () => statsService.charts(),
  });

  const o = overview.data;
  const c = charts.data;
  const loading = overview.isLoading;
  const chartsLoading = charts.isLoading;

  const reportsByStatus = c?.reportsByStatus ?? [];
  const exhibitsByRoom = c?.exhibitsByRoom ?? [];
  const revisionsByState = c?.revisionsByState ?? [];
  const activity = c?.activityLast14Days ?? [];
  const ramp = categorical(scheme);

  const revSpark = activity.map((a) => a.revisions);
  const repSpark = activity.map((a) => a.reports);
  const weekDelta = (series: number[]): number | undefined => {
    if (series.length < 14) return undefined;
    const last = series.slice(-7).reduce((s, v) => s + v, 0);
    const prev = series.slice(-14, -7).reduce((s, v) => s + v, 0);
    if (prev === 0) return last > 0 ? 100 : 0;
    return Math.round(((last - prev) / prev) * 100);
  };

  const refreshing = overview.isFetching || charts.isFetching;
  const handleRefresh = () => {
    void overview.refetch();
    void charts.refetch();
  };

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Xin chào, ${user?.displayName ?? 'Admin'}`}
        actions={
          <Button variant="default" loading={refreshing} disabled={refreshing} onClick={handleRefresh}>
            Làm mới
          </Button>
        }
      />

      {(overview.isError || charts.isError) && (
        <Alert
          color="red"
          variant="light"
          icon={<IconAlertTriangle size={18} />}
          title="Không tải được số liệu"
          mb="md"
        >
          Đã xảy ra lỗi khi lấy số liệu Dashboard. Vui lòng thử tải lại trang.
        </Alert>
      )}

      <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }}>
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} height={92} radius="md" />)
        ) : (
          <>
            <StatCard
              label="Phòng trưng bày"
              value={o?.rooms.total ?? 0}
              subtitle={`${o?.rooms.active ?? 0} hoạt động · ${o?.rooms.archived ?? 0} lưu trữ`}
              icon={<IconBuildingArch size={24} />}
              color="aura"
              accent={ramp[0]}
            />
            <StatCard
              label="Hiện vật"
              value={o?.exhibits.total ?? 0}
              subtitle={`${o?.exhibits.visible ?? 0} hiển thị · ${o?.exhibits.hidden ?? 0} đang ẩn`}
              icon={<IconArtboard size={24} />}
              color="teal"
              accent={ramp[2]}
            />
            <StatCard
              label="Chờ duyệt"
              value={o?.revisions.inReview ?? 0}
              subtitle={`${o?.revisions.draft ?? 0} bản nháp đang biên tập`}
              icon={<IconChecklist size={24} />}
              color="yellow"
              accent={ramp[3]}
              delta={weekDelta(revSpark)}
              spark={revSpark}
            />
            <StatCard
              label="Báo cáo mở"
              value={o?.reports.open ?? 0}
              subtitle={`${o?.reports.inProgress ?? 0} đang xử lý`}
              icon={<IconFlag size={24} />}
              color="red"
              accent={reportStatusColor('open', scheme)}
              delta={weekDelta(repSpark)}
              spark={repSpark}
            />
          </>
        )}
      </SimpleGrid>

      {hasPermission(PERMISSIONS.REVISION_PUBLISH) && <NewsletterCard />}

      <Paper withBorder radius="md" p="md" mt="lg">
        <Group justify="space-between" wrap="wrap">
          <Group gap="xs">
            <IconServer size={20} />
            <Text fw={600}>Trạng thái hệ thống</Text>
          </Group>
          <Group gap="lg" wrap="wrap">
            <Badge color="green" variant="light">
              API: {o?.system.api ?? '—'}
            </Badge>
            <Badge color={o?.system.db === 'down' ? 'red' : 'green'} variant="light">
              Database: {o?.system.db ?? '—'}
            </Badge>
            <Text size="sm" c="dimmed">
              Uptime: {o ? formatUptime(o.system.uptimeSec) : '—'}
            </Text>
            <Text size="sm" c="dimmed">
              Giờ máy chủ:{' '}
              {o ? new Date(o.system.serverTime).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—'}
            </Text>
          </Group>
        </Group>
      </Paper>

      <div className={classes.analytics} data-motion="panel" data-motion-delay="1">
        <div className={classes.activity}>
          <ChartCard
            title="Hoạt động 14 ngày"
            description="Revision tạo mới và báo cáo gửi về mỗi ngày"
            loading={chartsLoading}
            empty={activity.every((a) => a.revisions === 0 && a.reports === 0)}
          >
            <ComboChart
              ariaLabel="Hoạt động 14 ngày"
              categories={activity.map((a) => a.date.slice(5).replace('-', '/'))}
              columns={{ name: 'Revision', color: ramp[0] ?? '', data: activity.map((a) => a.revisions) }}
              line={{ name: 'Báo cáo', color: ramp[1] ?? '', data: activity.map((a) => a.reports) }}
            />
          </ChartCard>
        </div>
        <ChartCard
          title="Báo cáo theo trạng thái"
          description="Phân bố báo cáo vi phạm hiện tại"
          loading={chartsLoading}
          empty={reportsByStatus.length === 0}
        >
          <DonutChart
            ariaLabel="Báo cáo theo trạng thái"
            slices={reportsByStatus.map((r) => ({
              label: REPORT_STATUS_VI[r.label] ?? r.label,
              value: r.count,
              color: reportStatusColor(r.label, scheme),
            }))}
          />
        </ChartCard>

        <ChartCard
          title="Hiện vật theo phòng"
          description="Số hiện vật đang có ở mỗi phòng trưng bày"
          loading={chartsLoading}
          empty={exhibitsByRoom.length === 0}
        >
          <BarChart
            ariaLabel="Hiện vật theo phòng"
            orientation="horizontal"
            data={exhibitsByRoom.map((e) => ({ label: e.label, value: e.count, color: ramp[0] ?? '' }))}
          />
        </ChartCard>


        <ChartCard
          title="Revision theo trạng thái"
          description="Phân bố phiên bản nội dung theo trạng thái duyệt"
          loading={chartsLoading}
          empty={revisionsByState.length === 0}
        >
          <BarChart
            ariaLabel="Revision theo trạng thái"
            data={revisionsByState.map((r, i) => ({
              label: REVISION_STATE_VI[r.label] ?? r.label,
              value: r.count,
              color: ramp[i % ramp.length] ?? '',
            }))}
          />
        </ChartCard>
      </div>
    </>
  );
}