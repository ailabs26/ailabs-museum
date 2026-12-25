import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Code,
  Drawer,
  Group,
  Loader,
  NumberInput,
  PasswordInput,
  Select,
  Slider,
  Stack,
  Switch,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDisclosure } from '@mantine/hooks';
import { IconAlertCircle, IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AI_PROVIDER_PRESETS, aiService, type AiProvider } from '@/services/ai.service';
import { Column, DataTable } from '@/shared/components/data/DataTable';
import { confirmAction } from '@/shared/components/feedback/confirm';
import { notify } from '@/shared/components/feedback/notify';
import {
  buildProviderInput,
  createProviderFormValues,
  getProviderPresetPatch,
  KIND_LABEL,
  PROVIDER_FORM_VALIDATORS,
  type ProviderFormValues,
} from './aiAssistantHelpers';

/** Tab quản lý các nhà cung cấp LLM (thêm, sửa, xóa, thử kết nối, chọn đang dùng). */
export function ProvidersTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const [opened, drawer] = useDisclosure(false);
  const [editing, setEditing] = useState<AiProvider | null>(null);
  const providers = useQuery({ queryKey: ['ai-providers'], queryFn: aiService.listProviders });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['ai-providers'] });

  const activate = useMutation({
    mutationFn: aiService.activateProvider,
    onSuccess: (provider) => {
      refresh();
      notify.success(`Đang dùng ${provider.name} để trả lời`);
    },
    onError: (error: Error) => notify.error(error.message),
  });
  const remove = useMutation({
    mutationFn: aiService.deleteProvider,
    onSuccess: () => {
      refresh();
      notify.success('Đã xóa nhà cung cấp');
    },
    onError: (error: Error) => notify.error(error.message),
  });
  const test = useMutation({
    mutationFn: aiService.testProvider,
    onSuccess: (result) =>
      result.ok
        ? notify.success(`Kết nối tốt (${result.latencyMs} ms): "${result.reply}"`)
        : notify.error(result.error ?? 'Kết nối thất bại'),
    onError: (error: Error) => notify.error(error.message),
  });

  const columns: Column<AiProvider>[] = [
    {
      key: 'name',
      header: 'Nhà cung cấp',
      render: (row) => (
        <div>
          <Group gap={6}>
            <Text size="sm" fw={600}>
              {row.name}
            </Text>
            {row.isActive && (
              <Badge size="xs" color="teal">
                Đang dùng
              </Badge>
            )}
          </Group>
          <Text size="xs" c="dimmed">
            {KIND_LABEL.get(row.kind) ?? row.kind}
          </Text>
        </div>
      ),
    },
    { key: 'model', header: 'Model', render: (row) => <Code>{row.model}</Code> },
    {
      key: 'url',
      header: 'Base URL',
      render: (row) => (
        <Text size="xs" c="dimmed" style={{ wordBreak: 'break-all' }}>
          {row.baseUrl}
        </Text>
      ),
    },
    {
      key: 'key',
      header: 'Khóa',
      render: (row) =>
        row.hasApiKey ? (
          <Code>••••{row.apiKeyLast4}</Code>
        ) : (
          <Text size="xs" c="dimmed">
            Không có
          </Text>
        ),
    },
    {
      key: 'params',
      header: 'Tham số',
      render: (row) => (
        <Text size="xs">
          t={row.temperature} · tối đa {row.maxTokens} token
        </Text>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (row) =>
        canManage ? (
          <Group gap={4} justify="flex-end" wrap="nowrap">
            <Button
              size="compact-sm"
              variant="light"
              loading={test.isPending && test.variables === row.id}
              onClick={() => test.mutate(row.id)}
            >
              Thử
            </Button>
            {!row.isActive && (
              <Button size="compact-sm" variant="light" color="teal" onClick={() => activate.mutate(row.id)}>
                Dùng
              </Button>
            )}
            <Tooltip label="Sửa">
              <Button
                size="compact-sm"
                variant="subtle"
                aria-label={`Sửa ${row.name}`}
                onClick={() => {
                  setEditing(row);
                  drawer.open();
                }}
              >
                <IconPencil size={16} />
              </Button>
            </Tooltip>
            <Tooltip label="Xóa">
              <Button
                size="compact-sm"
                variant="subtle"
                color="red"
                aria-label={`Xóa ${row.name}`}
                onClick={() =>
                  confirmAction({
                    danger: true,
                    confirmLabel: 'Xóa',
                    message: row.isActive
                      ? `Xóa "${row.name}"? Đây là nhà cung cấp đang dùng: trợ lý sẽ ngừng trả lời tới khi chọn nhà cung cấp khác.`
                      : `Xóa "${row.name}"?`,
                    onConfirm: () => remove.mutate(row.id),
                  })
                }
              >
                <IconTrash size={16} />
              </Button>
            </Tooltip>
          </Group>
        ) : null,
    },
  ];

  return (
    <Stack>
      <Group justify="space-between" align="flex-start">
        <Text size="sm" c="dimmed" maw={720}>
          Mọi nhà cung cấp đều gọi qua chuẩn OpenAI <Code>/chat/completions</Code>: Google AI Studio, OpenRouter,
          OpenAI, Groq, DeepSeek, Ollama hoặc bất kỳ dịch vụ tương thích nào. Khóa được mã hóa khi lưu và không bao giờ
          hiển thị lại.
        </Text>
        {canManage && (
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => {
              setEditing(null);
              drawer.open();
            }}
          >
            Thêm nhà cung cấp
          </Button>
        )}
      </Group>
      {providers.isLoading ? (
        <Group justify="center" py="xl">
          <Loader />
        </Group>
      ) : providers.isError ? (
        <Alert color="red" title="Không tải được nhà cung cấp" icon={<IconAlertCircle size={18} />} />
      ) : (
        <DataTable
          columns={columns}
          data={providers.data ?? []}
          rowKey={(row) => row.id}
          minWidth={900}
          emptyText="Chưa có nhà cung cấp. Thêm một nhà cung cấp (ví dụ Google AI Studio) để trợ lý trả lời được."
        />
      )}
      {canManage && opened && (
        <ProviderDrawer key={editing?.id ?? 'new'} opened onClose={drawer.close} editing={editing} onSaved={refresh} />
      )}
    </Stack>
  );
}

function ProviderDrawer({
  opened,
  onClose,
  editing,
  onSaved,
}: {
  opened: boolean;
  onClose: () => void;
  editing: AiProvider | null;
  onSaved: () => void;
}) {
  const form = useForm<ProviderFormValues>({
    initialValues: createProviderFormValues(editing),
    validate: PROVIDER_FORM_VALIDATORS,
  });
  const preset = AI_PROVIDER_PRESETS.find((item) => item.kind === form.values.kind);

  const save = useMutation({
    mutationFn: (values: ProviderFormValues) => {
      const input = buildProviderInput(values, Boolean(editing));
      return editing ? aiService.updateProvider(editing.id, input) : aiService.createProvider(input);
    },
    onSuccess: () => {
      onSaved();
      notify.success(editing ? 'Đã lưu nhà cung cấp' : 'Đã thêm nhà cung cấp');
      onClose();
    },
    onError: (error: Error) => notify.error(error.message),
  });

  const choosePreset = (kind: string | null) => {
    const patch = getProviderPresetPatch(kind, Boolean(editing));
    if (patch) form.setValues(patch);
  };

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      position="right"
      size="md"
      title={editing ? `Sửa ${editing.name}` : 'Thêm nhà cung cấp LLM'}
    >
      <form onSubmit={form.onSubmit((values) => save.mutate(values))}>
        <Stack>
          <Select
            label="Loại"
            data={AI_PROVIDER_PRESETS.map((item) => ({ value: item.kind, label: item.label }))}
            value={form.values.kind}
            onChange={choosePreset}
            allowDeselect={false}
          />
          <TextInput label="Tên hiển thị" withAsterisk {...form.getInputProps('name')} />
          <TextInput
            label="Base URL"
            withAsterisk
            description="Không gồm /chat/completions"
            {...form.getInputProps('baseUrl')}
          />
          <TextInput
            label="Model"
            withAsterisk
            description="Tên model đúng như nhà cung cấp quy định"
            {...form.getInputProps('model')}
          />
          <PasswordInput
            label="API key"
            description={
              editing?.hasApiKey
                ? `Đang có khóa ••••${editing.apiKeyLast4}. Để trống để giữ nguyên (đổi Base URL sang máy chủ khác thì phải nhập lại).`
                : `Lấy tại: ${preset?.keyHint ?? '—'}`
            }
            autoComplete="off"
            {...form.getInputProps('apiKey')}
          />
          {editing?.hasApiKey && (
            <Switch
              label="Xóa khóa đang lưu"
              {...form.getInputProps('clearKey', { type: 'checkbox' })}
              disabled={!!form.values.apiKey}
            />
          )}
          <div>
            <Text size="sm" fw={500}>
              Temperature: {form.values.temperature}
            </Text>
            <Text size="xs" c="dimmed" mb={6}>
              Thấp = bám sát nội dung, cao = sáng tạo hơn. Nên để 0.2–0.4.
            </Text>
            <Slider min={0} max={1.5} step={0.1} {...form.getInputProps('temperature')} aria-label="Temperature" />
          </div>
          <NumberInput
            label="Số token tối đa của câu trả lời"
            min={64}
            max={8192}
            allowDecimal={false}
            description="Giới hạn độ dài và chi phí mỗi câu trả lời"
            {...form.getInputProps('maxTokens')}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" loading={save.isPending}>
              {editing ? 'Lưu' : 'Thêm'}
            </Button>
          </Group>
        </Stack>
      </form>
    </Drawer>
  );
}
