import { useState } from 'react';
import {
  Alert, Badge, Button, Code, Drawer, Group, Loader, NumberInput, Paper, PasswordInput, SegmentedControl, Select,
  SimpleGrid, Slider, Stack, Switch, Table, Tabs, Text, Textarea, TextInput, Tooltip, useComputedColorScheme,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle, IconBolt, IconChartBar, IconCheck, IconDatabase, IconDownload, IconFileTypeCsv, IconHistory,
  IconMessageQuestion, IconPencil, IconPlugConnected, IconPlus, IconRefresh, IconSettings, IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { PERMISSIONS } from '@/core/auth/permissions';
import { useAuth } from '@/core/auth/use-auth';
import { saveBlob } from '@/helpers/saveBlob';
import {
  AI_PROVIDER_PRESETS, aiService, type AiAnswerStatus, type AiProvider, type AiProviderInput, type AiProviderKind,
  type AiQuestionRow, type AiSettingsInput,
} from '@/services/ai.service';
import { ChartCard, ComboChart, categorical } from '@/shared/components/charts';
import { Column, DataTable } from '@/shared/components/data/DataTable';
import { StatCard } from '@/shared/components/data/StatCard';
import { confirmAction } from '@/shared/components/feedback/confirm';
import { notify } from '@/shared/components/feedback/notify';
import { PageHeader } from '@/shared/components/layout/PageHeader';

const STATUS_LABEL: Record<AiAnswerStatus, { label: string; color: string }> = {
  answered: { label: 'Đã trả lời', color: 'teal' },
  no_context: { label: 'Không có thông tin', color: 'yellow' },
  error: { label: 'Lỗi nhà cung cấp', color: 'red' },
  limited: { label: 'Vượt trần/ngày', color: 'orange' },
  disabled: { label: 'Trợ lý tắt', color: 'gray' },
};

const KIND_LABEL = new Map(AI_PROVIDER_PRESETS.map((preset) => [preset.kind, preset.label]));
const number = new Intl.NumberFormat('vi-VN');

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function useExport<T>(fn: (arg: T) => Promise<{ blob: Blob; filename: string }>) {
  return useMutation({
    mutationFn: fn,
    onSuccess: ({ blob, filename }) => saveBlob(blob, filename),
    onError: (error: Error) => notify.error(error.message),
  });
}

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

// ---------------- Tổng quan ----------------

function OverviewTab() {
  const scheme = useComputedColorScheme('light');
  const ramp = categorical(scheme);
  const [days, setDays] = useState('30');
  const stats = useQuery({ queryKey: ['ai-stats', days], queryFn: () => aiService.stats(Number(days)) });
  const exportStats = useExport(() => aiService.exportStats(Number(days)));
  const exportReport = useExport(() => aiService.exportReport(Number(days)));
  const data = stats.data;
  const totals = data?.totals;
  const answeredRate = totals && totals.total ? Math.round((totals.answered / totals.total) * 100) : 0;

  return (
    <Stack gap="lg">
      <Group justify="space-between">
        <SegmentedControl value={days} onChange={setDays} aria-label="Khoảng thời gian"
          data={[{ value: '7', label: '7 ngày' }, { value: '30', label: '30 ngày' }, { value: '90', label: '90 ngày' }]} />
        <Group gap="xs">
          <Button variant="default" leftSection={<IconFileTypeCsv size={16} />} loading={exportStats.isPending}
            onClick={() => exportStats.mutate(undefined)}>Xuất CSV theo ngày</Button>
          <Button variant="default" leftSection={<IconDownload size={16} />} loading={exportReport.isPending}
            onClick={() => exportReport.mutate(undefined)}>Báo cáo đầy đủ (JSON)</Button>
        </Group>
      </Group>

      {stats.isError ? (
        <Alert color="red" title="Không tải được thống kê" icon={<IconAlertCircle size={18} />}>
          <Button mt="sm" variant="light" color="red" onClick={() => void stats.refetch()}>Thử lại</Button>
        </Alert>
      ) : (
        <>
          <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }}>
            <StatCard label="Câu hỏi" value={totals ? number.format(totals.total) : '—'} icon={<IconMessageQuestion size={22} />}
              subtitle={data ? `Hôm nay gọi LLM ${data.today.llmCalls}${data.today.dailyLimit ? ` / ${data.today.dailyLimit}` : ''}` : undefined} />
            <StatCard label="Tỉ lệ trả lời được" value={totals ? `${answeredRate}%` : '—'} color="teal" icon={<IconCheck size={22} />}
              subtitle={totals ? `${totals.noContext} câu không có thông tin` : undefined} />
            <StatCard label="Token đã dùng" value={totals ? number.format(totals.promptTokens + totals.completionTokens) : '—'} color="grape"
              icon={<IconBolt size={22} />} subtitle={totals ? `vào ${number.format(totals.promptTokens)} · ra ${number.format(totals.completionTokens)}` : undefined} />
            <StatCard label="Độ trễ trung bình" value={totals ? `${(totals.avgLatencyMs / 1000).toFixed(1)}s` : '—'} color="orange"
              icon={<IconHistory size={22} />} subtitle={totals ? `p95 ${(totals.p95LatencyMs / 1000).toFixed(1)}s · ${totals.error} lỗi` : undefined} />
          </SimpleGrid>

          <ChartCard title="Lưu lượng theo ngày" description="Cột: số câu hỏi · đường: số câu trả lời được" loading={stats.isLoading}
            empty={!!data && data.totals.total === 0}>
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
              <Text fw={600} mb="sm">Theo nhà cung cấp / model</Text>
              {data?.byModel.length ? (
                <Table.ScrollContainer minWidth={420}>
                  <Table striped>
                    <Table.Thead><Table.Tr><Table.Th>Model</Table.Th><Table.Th ta="right">Câu</Table.Th><Table.Th ta="right">Lỗi</Table.Th><Table.Th ta="right">Token</Table.Th><Table.Th ta="right">Trễ TB</Table.Th></Table.Tr></Table.Thead>
                    <Table.Tbody>
                      {data.byModel.map((row) => (
                        <Table.Tr key={`${row.provider}:${row.model}`}>
                          <Table.Td><Text size="sm">{row.model}</Text><Text size="xs" c="dimmed">{row.provider ?? '—'}</Text></Table.Td>
                          <Table.Td ta="right">{number.format(row.total)}</Table.Td>
                          <Table.Td ta="right">{row.errors}</Table.Td>
                          <Table.Td ta="right">{number.format(row.promptTokens + row.completionTokens)}</Table.Td>
                          <Table.Td ta="right">{(row.avgLatencyMs / 1000).toFixed(1)}s</Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              ) : <Text size="sm" c="dimmed">Chưa có câu hỏi nào gửi tới nhà cung cấp.</Text>}
            </Paper>
            <Paper withBorder radius="md" p="md">
              <Text fw={600} mb="sm">Nội dung được hỏi nhiều</Text>
              {data?.topSources.length ? (
                <Stack gap={6}>
                  {data.topSources.map((row) => (
                    <Group key={`${row.type}:${row.id}`} justify="space-between" wrap="nowrap">
                      <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
                        <Badge size="xs" variant="light" color={row.type === 'exhibit' ? 'blue' : 'grape'}>{row.type === 'exhibit' ? 'Hiện vật' : 'Bài viết'}</Badge>
                        <Text size="sm" truncate component={Link} to={row.url} target="_blank">{row.title}</Text>
                      </Group>
                      <Text size="sm" fw={600}>{row.total}</Text>
                    </Group>
                  ))}
                </Stack>
              ) : <Text size="sm" c="dimmed">Chưa có dữ liệu.</Text>}
              {!!data?.byLocale.length && (
                <Group gap={6} mt="md">
                  <Text size="xs" c="dimmed">Ngôn ngữ:</Text>
                  {data.byLocale.map((row) => <Badge key={row.locale} variant="outline" size="sm">{row.locale.toUpperCase()} · {row.total}</Badge>)}
                </Group>
              )}
            </Paper>
          </SimpleGrid>
        </>
      )}
    </Stack>
  );
}

// ---------------- Nhà cung cấp ----------------

function ProvidersTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const [opened, drawer] = useDisclosure(false);
  const [editing, setEditing] = useState<AiProvider | null>(null);
  const providers = useQuery({ queryKey: ['ai-providers'], queryFn: aiService.listProviders });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['ai-providers'] });

  const activate = useMutation({
    mutationFn: aiService.activateProvider,
    onSuccess: (provider) => { refresh(); notify.success(`Đang dùng ${provider.name} để trả lời`); },
    onError: (error: Error) => notify.error(error.message),
  });
  const remove = useMutation({
    mutationFn: aiService.deleteProvider,
    onSuccess: () => { refresh(); notify.success('Đã xóa nhà cung cấp'); },
    onError: (error: Error) => notify.error(error.message),
  });
  const test = useMutation({
    mutationFn: aiService.testProvider,
    onSuccess: (result) => (result.ok
      ? notify.success(`Kết nối tốt (${result.latencyMs} ms): "${result.reply}"`)
      : notify.error(result.error ?? 'Kết nối thất bại')),
    onError: (error: Error) => notify.error(error.message),
  });

  const columns: Column<AiProvider>[] = [
    {
      key: 'name', header: 'Nhà cung cấp',
      render: (row) => (
        <div>
          <Group gap={6}><Text size="sm" fw={600}>{row.name}</Text>{row.isActive && <Badge size="xs" color="teal">Đang dùng</Badge>}</Group>
          <Text size="xs" c="dimmed">{KIND_LABEL.get(row.kind) ?? row.kind}</Text>
        </div>
      ),
    },
    { key: 'model', header: 'Model', render: (row) => <Code>{row.model}</Code> },
    { key: 'url', header: 'Base URL', render: (row) => <Text size="xs" c="dimmed" style={{ wordBreak: 'break-all' }}>{row.baseUrl}</Text> },
    { key: 'key', header: 'Khóa', render: (row) => (row.hasApiKey ? <Code>••••{row.apiKeyLast4}</Code> : <Text size="xs" c="dimmed">Không có</Text>) },
    { key: 'params', header: 'Tham số', render: (row) => <Text size="xs">t={row.temperature} · tối đa {row.maxTokens} token</Text> },
    {
      key: 'actions', header: '', align: 'right',
      render: (row) => canManage ? (
        <Group gap={4} justify="flex-end" wrap="nowrap">
          <Button size="compact-sm" variant="light" loading={test.isPending && test.variables === row.id} onClick={() => test.mutate(row.id)}>Thử</Button>
          {!row.isActive && (
            <Button size="compact-sm" variant="light" color="teal" onClick={() => activate.mutate(row.id)}>Dùng</Button>
          )}
          <Tooltip label="Sửa">
            <Button size="compact-sm" variant="subtle" aria-label={`Sửa ${row.name}`} onClick={() => { setEditing(row); drawer.open(); }}>
              <IconPencil size={16} />
            </Button>
          </Tooltip>
          <Tooltip label="Xóa">
            <Button size="compact-sm" variant="subtle" color="red" aria-label={`Xóa ${row.name}`}
              onClick={() => confirmAction({
                danger: true, confirmLabel: 'Xóa',
                message: row.isActive ? `Xóa "${row.name}"? Đây là nhà cung cấp đang dùng: trợ lý sẽ ngừng trả lời tới khi chọn nhà cung cấp khác.` : `Xóa "${row.name}"?`,
                onConfirm: () => remove.mutate(row.id),
              })}><IconTrash size={16} /></Button>
          </Tooltip>
        </Group>
      ) : null,
    },
  ];

  return (
    <Stack>
      <Group justify="space-between" align="flex-start">
        <Text size="sm" c="dimmed" maw={720}>
          Mọi nhà cung cấp đều gọi qua chuẩn OpenAI <Code>/chat/completions</Code>: Google AI Studio, OpenRouter, OpenAI, Groq, DeepSeek,
          Ollama hoặc bất kỳ dịch vụ tương thích nào. Khóa được mã hóa khi lưu và không bao giờ hiển thị lại.
        </Text>
        {canManage && <Button leftSection={<IconPlus size={16} />} onClick={() => { setEditing(null); drawer.open(); }}>Thêm nhà cung cấp</Button>}
      </Group>
      {providers.isLoading ? (
        <Group justify="center" py="xl"><Loader /></Group>
      ) : providers.isError ? (
        <Alert color="red" title="Không tải được nhà cung cấp" icon={<IconAlertCircle size={18} />} />
      ) : (
        <DataTable columns={columns} data={providers.data ?? []} rowKey={(row) => row.id} minWidth={900}
          emptyText="Chưa có nhà cung cấp. Thêm một nhà cung cấp (ví dụ Google AI Studio) để trợ lý trả lời được." />
      )}
      {canManage && opened && (
        <ProviderDrawer key={editing?.id ?? 'new'} opened onClose={drawer.close} editing={editing} onSaved={refresh} />
      )}
    </Stack>
  );
}

function ProviderDrawer({ opened, onClose, editing, onSaved }: {
  opened: boolean; onClose: () => void; editing: AiProvider | null; onSaved: () => void;
}) {
  const initial = editing ?? AI_PROVIDER_PRESETS[0];
  const form = useForm({
    initialValues: {
      name: editing?.name ?? AI_PROVIDER_PRESETS[0].label,
      kind: initial.kind as AiProviderKind,
      baseUrl: initial.baseUrl,
      model: initial.model,
      apiKey: '',
      clearKey: false,
      temperature: editing?.temperature ?? 0.3,
      maxTokens: editing?.maxTokens ?? 800,
    },
    validate: {
      name: (value) => (value.trim() ? null : 'Nhập tên'),
      baseUrl: (value) => (/^https?:\/\/\S+$/.test(value.trim()) ? null : 'Base URL bắt đầu bằng http:// hoặc https://'),
      model: (value) => (value.trim() ? null : 'Nhập tên model'),
    },
  });
  const preset = AI_PROVIDER_PRESETS.find((item) => item.kind === form.values.kind);

  const save = useMutation({
    mutationFn: (values: typeof form.values) => {
      const input: AiProviderInput = {
        name: values.name.trim(), kind: values.kind, baseUrl: values.baseUrl.trim(), model: values.model.trim(),
        temperature: values.temperature, maxTokens: values.maxTokens,
      };
      if (values.apiKey.trim()) input.apiKey = values.apiKey.trim();
      else if (editing && values.clearKey) input.apiKey = '';
      return editing ? aiService.updateProvider(editing.id, input) : aiService.createProvider(input);
    },
    onSuccess: () => { onSaved(); notify.success(editing ? 'Đã lưu nhà cung cấp' : 'Đã thêm nhà cung cấp'); onClose(); },
    onError: (error: Error) => notify.error(error.message),
  });

  const choosePreset = (kind: string | null) => {
    const next = AI_PROVIDER_PRESETS.find((item) => item.kind === kind);
    if (!next) return;
    form.setValues({ kind: next.kind, baseUrl: next.baseUrl, model: next.model, ...(editing ? {} : { name: next.label }) });
  };

  return (
    <Drawer opened={opened} onClose={onClose} position="right" size="md"
      title={editing ? `Sửa ${editing.name}` : 'Thêm nhà cung cấp LLM'}>
      <form onSubmit={form.onSubmit((values) => save.mutate(values))}>
        <Stack>
          <Select label="Loại" data={AI_PROVIDER_PRESETS.map((item) => ({ value: item.kind, label: item.label }))}
            value={form.values.kind} onChange={choosePreset} allowDeselect={false} />
          <TextInput label="Tên hiển thị" withAsterisk {...form.getInputProps('name')} />
          <TextInput label="Base URL" withAsterisk description="Không gồm /chat/completions" {...form.getInputProps('baseUrl')} />
          <TextInput label="Model" withAsterisk description="Tên model đúng như nhà cung cấp quy định" {...form.getInputProps('model')} />
          <PasswordInput label="API key"
            description={editing?.hasApiKey ? `Đang có khóa ••••${editing.apiKeyLast4}. Để trống để giữ nguyên (đổi Base URL sang máy chủ khác thì phải nhập lại).` : `Lấy tại: ${preset?.keyHint ?? '—'}`}
            autoComplete="off" {...form.getInputProps('apiKey')} />
          {editing?.hasApiKey && (
            <Switch label="Xóa khóa đang lưu" {...form.getInputProps('clearKey', { type: 'checkbox' })} disabled={!!form.values.apiKey} />
          )}
          <div>
            <Text size="sm" fw={500}>Temperature: {form.values.temperature}</Text>
            <Text size="xs" c="dimmed" mb={6}>Thấp = bám sát nội dung, cao = sáng tạo hơn. Nên để 0.2–0.4.</Text>
            <Slider min={0} max={1.5} step={0.1} {...form.getInputProps('temperature')} aria-label="Temperature" />
          </div>
          <NumberInput label="Số token tối đa của câu trả lời" min={64} max={8192} allowDecimal={false}
            description="Giới hạn độ dài và chi phí mỗi câu trả lời" {...form.getInputProps('maxTokens')} />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>Hủy</Button>
            <Button type="submit" loading={save.isPending}>{editing ? 'Lưu' : 'Thêm'}</Button>
          </Group>
        </Stack>
      </form>
    </Drawer>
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
  const totalChunks = index.data?.summary.reduce((sum, row) => sum + row.chunks, 0) ?? 0;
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
  const filters = { status: status ?? undefined, q: search.trim() || undefined };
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
