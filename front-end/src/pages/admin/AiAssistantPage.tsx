import { useState } from 'react';
import {
  Alert, Badge, Button, Code, Drawer, Group, Loader, NumberInput, Paper, Select,
  SimpleGrid, Slider, Stack, Switch, Tabs, Text, Textarea, TextInput,
} from '@mantine/core';
import {
  IconAlertCircle, IconChartBar, IconDatabase, IconFileTypeCsv, IconHistory,
  IconPlugConnected, IconRefresh, IconSettings,
} from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PERMISSIONS } from '@/core/auth/permissions';
import { useAuth } from '@/core/auth/use-auth';
import {
  aiService, type AiAnswerStatus, type AiQuestionRow, type AiSettingsInput,
} from '@/services/ai.service';
import { Column, DataTable } from '@/shared/components/data/DataTable';
import { notify } from '@/shared/components/feedback/notify';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import {
  buildQuestionFilters,
  formatDateTime,
  STATUS_LABEL,
  sumIndexChunks,
  useExport,
} from './ai-assistant/aiAssistantHelpers';
import { OverviewTab } from './ai-assistant/OverviewTab';
import { ProvidersTab } from './ai-assistant/ProvidersTab';

/** Quản trị trợ lý AI: thống kê lưu lượng, nhà cung cấp LLM, cài đặt/chỉ mục, lịch sử câu hỏi + xuất dữ liệu. */
export function AiAssistantPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.APIKEY_MANAGE);
  const [tab, setTab] = useState<string | null>('overview');

  return (
    <>
      <PageHeader
        title="Trợ lý AI"
        description="Khách hỏi đáp về hiện vật và bài viết; trợ lý chỉ trả lời từ nội dung đã công khai và luôn kèm nguồn."
      />
      <Tabs value={tab} onChange={setTab} keepMounted={false}>
        <Tabs.List mb="lg">
          <Tabs.Tab value="overview" leftSection={<IconChartBar size={16} />}>Tổng quan</Tabs.Tab>
          <Tabs.Tab value="providers" leftSection={<IconPlugConnected size={16} />}>Nhà cung cấp</Tabs.Tab>
          <Tabs.Tab value="settings" leftSection={<IconSettings size={16} />}>Cài đặt &amp; chỉ mục</Tabs.Tab>
          <Tabs.Tab value="questions" leftSection={<IconHistory size={16} />}>Lịch sử câu hỏi</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="overview"><OverviewTab /></Tabs.Panel>
        <Tabs.Panel value="providers"><ProvidersTab canManage={canManage} /></Tabs.Panel>
        <Tabs.Panel value="settings"><SettingsTab canManage={canManage} /></Tabs.Panel>
        <Tabs.Panel value="questions"><QuestionsTab /></Tabs.Panel>
      </Tabs>
    </>
  );
}

// ---------------- Cài đặt & chỉ mục ----------------

function SettingsTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ['ai-settings'], queryFn: aiService.getSettings });
  const index = useQuery({ queryKey: ['ai-index'], queryFn: aiService.indexStatus });
  const providers = useQuery({ queryKey: ['ai-providers'], queryFn: aiService.listProviders });
  const [draft, setDraft] = useState<AiSettingsInput | null>(null);
  const values = { ...settings.data, ...draft };

  const save = useMutation({
    mutationFn: (input: AiSettingsInput) => aiService.updateSettings(input),
    onSuccess: (saved) => {
      queryClient.setQueryData(['ai-settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['public-ai-status'] });
      setDraft(null);
      notify.success('Đã lưu cài đặt');
    },
    onError: (error: Error) => notify.error(error.message),
  });
  const rebuild = useMutation({
    mutationFn: aiService.rebuildIndex,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['ai-index'] });
      notify.success(`Lập chỉ mục xong: ${result.sources} nguồn, ${result.chunks} đoạn (embed mới ${result.embedded}, xóa ${result.removed})`);
    },
    onError: (error: Error) => notify.error(error.message),
  });

  if (settings.isLoading) return <Group justify="center" py="xl"><Loader /></Group>;
  if (settings.isError || !settings.data) return <Alert color="red" title="Không tải được cài đặt" icon={<IconAlertCircle size={18} />} />;

  const activeProvider = providers.data?.find((provider) => provider.isActive);
  const totalChunks = sumIndexChunks(index.data?.summary);
  const set = (patch: AiSettingsInput) => setDraft((current) => ({ ...current, ...patch }));

  return (
    <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
      <Paper withBorder radius="md" p="lg">
        <Stack>
          <Text fw={600}>Cài đặt trả lời</Text>
          {!index.data?.embeddingConfigured && (
            <Alert color="yellow" icon={<IconAlertCircle size={18} />}>
              Máy chủ chưa có <Code>AI_EMBEDDING_API_KEY</Code> nên chưa tìm được nội dung liên quan.
            </Alert>
          )}
          {!activeProvider && providers.isSuccess && (
            <Alert color="yellow" icon={<IconAlertCircle size={18} />}>Chưa có nhà cung cấp đang dùng — thêm ở tab Nhà cung cấp.</Alert>
          )}
          <Switch label="Bật trợ lý cho khách" description="Tắt: nút “Hỏi trợ lý” biến mất khỏi trang khách"
            checked={!!values.enabled} disabled={!canManage} onChange={(event) => set({ enabled: event.currentTarget.checked })} />
          <NumberInput label="Trần câu hỏi gửi LLM mỗi ngày" description="Toàn hệ thống, theo giờ Việt Nam. 0 = không giới hạn"
            min={0} max={100000} allowDecimal={false} disabled={!canManage} value={values.dailyLimit}
            onChange={(value) => set({ dailyLimit: Number(value) || 0 })} />
          <NumberInput label="Số đoạn nội dung đưa vào ngữ cảnh" min={1} max={12} allowDecimal={false} disabled={!canManage}
            value={values.topK} onChange={(value) => set({ topK: Number(value) || 1 })} />
          <div>
            <Text size="sm" fw={500}>Ngưỡng liên quan: {values.minScore?.toFixed(2)}</Text>
            <Text size="xs" c="dimmed" mb={6}>Đoạn tốt nhất thấp hơn ngưỡng → trả lời “chưa có thông tin” mà không gọi LLM (không tốn phí).</Text>
            <Slider min={0.3} max={0.9} step={0.01} disabled={!canManage} value={values.minScore ?? 0.55}
              onChange={(value) => set({ minScore: value })} aria-label="Ngưỡng liên quan" />
          </div>
          <Textarea label="Lời dặn thêm cho trợ lý" autosize minRows={3} maxLength={2000} disabled={!canManage}
            description="Ví dụ: giọng văn, cách xưng hô, thông tin cần nhắc khách"
            value={values.extraInstructions ?? ''} onChange={(event) => set({ extraInstructions: event.currentTarget.value || null })} />
          {canManage && (
            <Group justify="flex-end">
              <Button variant="default" disabled={!draft} onClick={() => setDraft(null)}>Hoàn tác</Button>
              <Button disabled={!draft} loading={save.isPending} onClick={() => draft && save.mutate(draft)}>Lưu cài đặt</Button>
            </Group>
          )}
        </Stack>
      </Paper>

      <Paper withBorder radius="md" p="lg">
        <Stack>
          <Group justify="space-between">
            <Text fw={600}>Chỉ mục nội dung</Text>
            <Badge leftSection={<IconDatabase size={12} />} variant="light">{index.data?.embeddingModel ?? '—'}</Badge>
          </Group>
          <Text size="sm" c="dimmed">
            Hiện vật đang công khai và bài viết đã đăng được cắt đoạn và chuyển thành vector để tìm kiếm theo ý nghĩa.
            Tự chạy lúc 04:00 hằng ngày; bấm “Lập chỉ mục ngay” sau khi đăng nội dung mới. Chỉ đoạn thay đổi mới tốn lượt embed.
          </Text>
          <SimpleGrid cols={2}>
            {(['exhibit', 'post'] as const).map((type) => {
              const row = index.data?.summary.find((item) => item.sourceType === type);
              return (
                <Paper key={type} withBorder p="sm" radius="sm">
                  <Text size="xs" c="dimmed">{type === 'exhibit' ? 'Hiện vật' : 'Bài viết'}</Text>
                  <Text fw={600} fz="xl">{row?.sources ?? 0}</Text>
                  <Text size="xs" c="dimmed">{row?.chunks ?? 0} đoạn · {formatDateTime(row?.updatedAt)}</Text>
                </Paper>
              );
            })}
          </SimpleGrid>
          {index.data?.lastError && <Alert color="red" title="Lần lập chỉ mục gần nhất lỗi">{index.data.lastError}</Alert>}
          {totalChunks === 0 && index.isSuccess && (
            <Alert color="blue">Chỉ mục đang trống — trợ lý sẽ trả lời “chưa có thông tin” cho mọi câu hỏi.</Alert>
          )}
          {canManage && (
            <Group justify="flex-end">
              <Button leftSection={<IconRefresh size={16} />} loading={rebuild.isPending || index.data?.running}
                disabled={!index.data?.embeddingConfigured} onClick={() => rebuild.mutate()}>Lập chỉ mục ngay</Button>
            </Group>
          )}
        </Stack>
      </Paper>
    </SimpleGrid>
  );
}

// ---------------- Lịch sử câu hỏi ----------------

function QuestionsTab() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<AiAnswerStatus | null>(null);
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState<AiQuestionRow | null>(null);
  const filters = buildQuestionFilters(status, search);
  const list = useQuery({
    queryKey: ['ai-questions', page, filters],
    queryFn: () => aiService.questions({ ...filters, page, pageSize: 20 }),
    placeholderData: (previous) => previous,
  });
  const exportCsv = useExport(() => aiService.exportQuestions(filters));

  const columns: Column<AiQuestionRow>[] = [
    { key: 'time', header: 'Thời điểm', width: 150, render: (row) => <Text size="xs">{formatDateTime(row.createdAt)}</Text> },
    { key: 'question', header: 'Câu hỏi', render: (row) => <Text size="sm" lineClamp={2}>{row.question}</Text> },
    {
      key: 'status', header: 'Kết quả', width: 150,
      render: (row) => <Badge variant="light" color={STATUS_LABEL[row.status].color}>{STATUS_LABEL[row.status].label}</Badge>,
    },
    { key: 'locale', header: 'NN', width: 50, render: (row) => row.locale.toUpperCase() },
    { key: 'tokens', header: 'Token', align: 'right', width: 80, render: (row) => (row.promptTokens + row.completionTokens) || '—' },
    { key: 'latency', header: 'Trễ', align: 'right', width: 70, render: (row) => (row.latencyMs ? `${(row.latencyMs / 1000).toFixed(1)}s` : '—') },
  ];

  return (
    <Stack>
      <Group justify="space-between" align="flex-end">
        <Group align="flex-end">
          <TextInput label="Tìm trong câu hỏi" value={search} w={260}
            onChange={(event) => { setSearch(event.currentTarget.value); setPage(1); }} />
          <Select label="Kết quả" clearable placeholder="Tất cả" w={200} value={status}
            data={Object.entries(STATUS_LABEL).map(([value, item]) => ({ value, label: item.label }))}
            onChange={(value) => { setStatus(value as AiAnswerStatus | null); setPage(1); }} />
        </Group>
        <Button variant="default" leftSection={<IconFileTypeCsv size={16} />} loading={exportCsv.isPending}
          onClick={() => exportCsv.mutate(undefined)}>Xuất CSV</Button>
      </Group>
      <Text size="xs" c="dimmed">Nhật ký không lưu IP hay thông tin định danh của khách. Xuất CSV theo bộ lọc hiện tại, tối đa 50.000 dòng.</Text>
      <DataTable columns={columns} data={list.data?.items ?? []} rowKey={(row) => row.id} loading={list.isLoading}
        onRowClick={setDetail} minWidth={820} page={page} pageSize={20} total={list.data?.total ?? 0} onPageChange={setPage}
        emptyText="Chưa có câu hỏi nào." />
      <Drawer opened={!!detail} onClose={() => setDetail(null)} position="right" size="lg" title="Chi tiết câu hỏi">
        {detail && (
          <Stack>
            <Group gap="xs">
              <Badge variant="light" color={STATUS_LABEL[detail.status].color}>{STATUS_LABEL[detail.status].label}</Badge>
              <Text size="xs" c="dimmed">{formatDateTime(detail.createdAt)} · {detail.locale.toUpperCase()}</Text>
            </Group>
            <div><Text size="xs" c="dimmed">Câu hỏi</Text><Text style={{ whiteSpace: 'pre-wrap' }}>{detail.question}</Text></div>
            {detail.answer && <div><Text size="xs" c="dimmed">Câu trả lời</Text><Text style={{ whiteSpace: 'pre-wrap' }}>{detail.answer}</Text></div>}
            {detail.error && <Alert color="red" title="Lỗi">{detail.error}</Alert>}
            {detail.sources.length > 0 && (
              <div>
                <Text size="xs" c="dimmed" mb={4}>Nguồn (điểm liên quan)</Text>
                <Stack gap={4}>
                  {detail.sources.map((source, index) => (
                    <Text key={`${source.type}:${source.id}`} size="sm">
                      [{index + 1}] <Link to={source.url} target="_blank">{source.title}</Link> · {source.score.toFixed(3)}
                    </Text>
                  ))}
                </Stack>
              </div>
            )}
            <SimpleGrid cols={2}>
              <Text size="sm">Model: <Code>{detail.model ?? '—'}</Code></Text>
              <Text size="sm">Nhà cung cấp: {detail.providerName ?? '—'}</Text>
              <Text size="sm">Token: {detail.promptTokens} vào · {detail.completionTokens} ra</Text>
              <Text size="sm">Độ trễ: {detail.latencyMs} ms</Text>
              <Text size="sm">Điểm cao nhất: {detail.topScore?.toFixed(3) ?? '—'}</Text>
              <Text size="sm">Trang: {detail.scopeType ? `${detail.scopeType} · ${detail.scopeId}` : '—'}</Text>
            </SimpleGrid>
          </Stack>
        )}
      </Drawer>
    </Stack>
  );
}
