import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  useComputedColorScheme,
} from '@mantine/core';
import {
  IconAlertCircle,
  IconBolt,
  IconCheck,
  IconDownload,
  IconFileTypeCsv,
  IconHistory,
  IconMessageQuestion,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { aiService } from '@/services/ai.service';
import { ChartCard, ComboChart, categorical } from '@/shared/components/charts';
import { StatCard } from '@/shared/components/data/StatCard';
import {
  calcAnsweredRate,
  formatLatencySeconds,
  formatTodayCallsSubtitle,
  useExport,
  viNumber,
} from './aiAssistantHelpers';

/** Tab Tổng quan của Trợ lý AI: thống kê lưu lượng, biểu đồ theo ngày, bảng model và nguồn hỏi nhiều. */
export function OverviewTab() {
  const scheme = useComputedColorScheme('light');
  const ramp = categorical(scheme);
  const [days, setDays] = useState('30');
  const stats = useQuery({ queryKey: ['ai-stats', days], queryFn: () => aiService.stats(Number(days)) });
  const exportStats = useExport(() => aiService.exportStats(Number(days)));
  const exportReport = useExport(() => aiService.exportReport(Number(days)));
  const data = stats.data;
  const totals = data?.totals;
  const answeredRate = calcAnsweredRate(totals);

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <SegmentedControl
          value={days}
          onChange={setDays}
          aria-label="Khoảng thời gian"
          data={[
            { value: '7', label: '7 ngày' },
            { value: '30', label: '30 ngày' },
            { value: '90', label: '90 ngày' },
          ]}
        />
        <Group gap="xs">
          <Button
            variant="default"
            leftSection={<IconFileTypeCsv size={16} />}
            loading={exportStats.isPending}
            onClick={() => exportStats.mutate(undefined)}
          >
            Xuất CSV theo ngày
          </Button>
          <Button
            variant="default"
            leftSection={<IconDownload size={16} />}
            loading={exportReport.isPending}
            onClick={() => exportReport.mutate(undefined)}
          >
            Báo cáo đầy đủ (JSON)
          </Button>
        </Group>
      </Group>

      {stats.isError ? (
        <Alert color="red" title="Không tải được thống kê" icon={<IconAlertCircle size={18} />}>
          <Button mt="sm" variant="light" color="red" onClick={() => void stats.refetch()}>
            Thử lại
          </Button>
        </Alert>
      ) : (
        <>
          <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }}>
            <StatCard
              label="Câu hỏi"
              value={totals ? viNumber.format(totals.total) : '—'}
              icon={<IconMessageQuestion size={22} />}
              subtitle={formatTodayCallsSubtitle(data?.today)}
            />
            <StatCard
              label="Tỉ lệ trả lời được"
              value={totals ? `${answeredRate}%` : '—'}
              color="teal"
              icon={<IconCheck size={22} />}
              subtitle={totals ? `${totals.noContext} câu không có thông tin` : undefined}
            />
            <StatCard
              label="Token đã dùng"
              value={totals ? viNumber.format(totals.promptTokens + totals.completionTokens) : '—'}
              color="grape"
              icon={<IconBolt size={22} />}
              subtitle={
                totals
                  ? `vào ${viNumber.format(totals.promptTokens)} · ra ${viNumber.format(totals.completionTokens)}`
                  : undefined
              }
            />
            <StatCard
              label="Độ trễ trung bình"
              value={totals ? formatLatencySeconds(totals.avgLatencyMs) : '—'}
              color="orange"
              icon={<IconHistory size={22} />}
              subtitle={totals ? `p95 ${formatLatencySeconds(totals.p95LatencyMs)} · ${totals.error} lỗi` : undefined}
            />
          </SimpleGrid>

          <ChartCard
            title="Lưu lượng theo ngày"
            description="Cột: số câu hỏi · đường: số câu trả lời được"
            loading={stats.isLoading}
            empty={!!data && data.totals.total === 0}
          >
            {data && (
              <ComboChart
                ariaLabel="Số câu hỏi và số câu trả lời được theo ngày"
                categories={data.daily.map((row) => row.day.slice(5))}
                columns={{ name: 'Câu hỏi', color: ramp[0] ?? '', data: data.daily.map((row) => row.total) }}
                line={{ name: 'Trả lời được', color: ramp[2] ?? '', data: data.daily.map((row) => row.answered) }}
              />
            )}
          </ChartCard>

          <SimpleGrid cols={{ base: 1, md: 2 }}>
            <Paper withBorder radius="md" p="md">
              <Text fw={600} mb="sm">
                Theo nhà cung cấp / model
              </Text>
              {data?.byModel.length ? (
                <Table.ScrollContainer minWidth={420}>
                  <Table striped>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Model</Table.Th>
                        <Table.Th ta="right">Câu</Table.Th>
                        <Table.Th ta="right">Lỗi</Table.Th>
                        <Table.Th ta="right">Token</Table.Th>
                        <Table.Th ta="right">Trễ TB</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {data.byModel.map((row) => (
                        <Table.Tr key={`${row.provider}:${row.model}`}>
                          <Table.Td>
                            <Text size="sm">{row.model}</Text>
                            <Text size="xs" c="dimmed">
                              {row.provider ?? '—'}
                            </Text>
                          </Table.Td>
                          <Table.Td ta="right">{viNumber.format(row.total)}</Table.Td>
                          <Table.Td ta="right">{row.errors}</Table.Td>
                          <Table.Td ta="right">{viNumber.format(row.promptTokens + row.completionTokens)}</Table.Td>
                          <Table.Td ta="right">{formatLatencySeconds(row.avgLatencyMs)}</Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              ) : (
                <Text size="sm" c="dimmed">
                  Chưa có câu hỏi nào gửi tới nhà cung cấp.
                </Text>
              )}
            </Paper>
            <Paper withBorder radius="md" p="md">
              <Text fw={600} mb="sm">
                Nội dung được hỏi nhiều
              </Text>
              {data?.topSources.length ? (
                <Stack gap={6}>
                  {data.topSources.map((row) => (
                    <Group key={`${row.type}:${row.id}`} justify="space-between" wrap="nowrap">
                      <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
                        <Badge size="xs" variant="light" color={row.type === 'exhibit' ? 'blue' : 'grape'}>
                          {row.type === 'exhibit' ? 'Hiện vật' : 'Bài viết'}
                        </Badge>
                        <Text size="sm" truncate component={Link} to={row.url} target="_blank">
                          {row.title}
                        </Text>
                      </Group>
                      <Text size="sm" fw={600}>
                        {row.total}
                      </Text>
                    </Group>
                  ))}
                </Stack>
              ) : (
                <Text size="sm" c="dimmed">
                  Chưa có dữ liệu.
                </Text>
              )}
              {!!data?.byLocale.length && (
                <Group gap={6} mt="md">
                  <Text size="xs" c="dimmed">
                    Ngôn ngữ:
                  </Text>
                  {data.byLocale.map((row) => (
                    <Badge key={row.locale} variant="outline" size="sm">
                      {row.locale.toUpperCase()} · {row.total}
                    </Badge>
                  ))}
                </Group>
              )}
            </Paper>
          </SimpleGrid>
        </>
      )}
    </Stack>
  );
}
