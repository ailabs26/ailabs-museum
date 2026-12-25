import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Code,
  Group,
  Loader,
  NumberInput,
  Paper,
  SimpleGrid,
  Slider,
  Stack,
  Switch,
  Text,
  Textarea,
} from '@mantine/core';
import { IconAlertCircle, IconDatabase, IconRefresh } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { aiService, type AiSettingsInput } from '@/services/ai.service';
import { notify } from '@/shared/components/feedback/notify';
import { formatDateTime, sumIndexChunks } from './aiAssistantHelpers';

/** Tab Cài đặt trả lời và quản lý chỉ mục nội dung (embedding) của Trợ lý AI. */
export function SettingsTab({ canManage }: { canManage: boolean }) {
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
      notify.success(
        `Lập chỉ mục xong: ${result.sources} nguồn, ${result.chunks} đoạn (embed mới ${result.embedded}, xóa ${result.removed})`,
      );
    },
    onError: (error: Error) => notify.error(error.message),
  });

  if (settings.isLoading) {
    return (
      <Group justify="center" py="xl">
        <Loader />
      </Group>
    );
  }
  if (settings.isError || !settings.data) {
    return <Alert color="red" title="Không tải được cài đặt" icon={<IconAlertCircle size={18} />} />;
  }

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
            <Alert color="yellow" icon={<IconAlertCircle size={18} />}>
              Chưa có nhà cung cấp đang dùng — thêm ở tab Nhà cung cấp.
            </Alert>
          )}
          <Switch
            label="Bật trợ lý cho khách"
            description="Tắt: nút “Hỏi trợ lý” biến mất khỏi trang khách"
            checked={!!values.enabled}
            disabled={!canManage}
            onChange={(event) => set({ enabled: event.currentTarget.checked })}
          />
          <NumberInput
            label="Trần câu hỏi gửi LLM mỗi ngày"
            description="Toàn hệ thống, theo giờ Việt Nam. 0 = không giới hạn"
            min={0}
            max={100000}
            allowDecimal={false}
            disabled={!canManage}
            value={values.dailyLimit}
            onChange={(value) => set({ dailyLimit: Number(value) || 0 })}
          />
          <NumberInput
            label="Số đoạn nội dung đưa vào ngữ cảnh"
            min={1}
            max={12}
            allowDecimal={false}
            disabled={!canManage}
            value={values.topK}
            onChange={(value) => set({ topK: Number(value) || 1 })}
          />
          <div>
            <Text size="sm" fw={500}>
              Ngưỡng liên quan: {values.minScore?.toFixed(2)}
            </Text>
            <Text size="xs" c="dimmed" mb={6}>
              Đoạn tốt nhất thấp hơn ngưỡng → trả lời “chưa có thông tin” mà không gọi LLM (không tốn phí).
            </Text>
            <Slider
              min={0.3}
              max={0.9}
              step={0.01}
              disabled={!canManage}
              value={values.minScore ?? 0.55}
              onChange={(value) => set({ minScore: value })}
              aria-label="Ngưỡng liên quan"
            />
          </div>
          <Textarea
            label="Lời dặn thêm cho trợ lý"
            autosize
            minRows={3}
            maxLength={2000}
            disabled={!canManage}
            description="Ví dụ: giọng văn, cách xưng hô, thông tin cần nhắc khách"
            value={values.extraInstructions ?? ''}
            onChange={(event) => set({ extraInstructions: event.currentTarget.value || null })}
          />
          {canManage && (
            <Group justify="flex-end">
              <Button variant="default" disabled={!draft} onClick={() => setDraft(null)}>
                Hoàn tác
              </Button>
              <Button disabled={!draft} loading={save.isPending} onClick={() => draft && save.mutate(draft)}>
                Lưu cài đặt
              </Button>
            </Group>
          )}
        </Stack>
      </Paper>

      <Paper withBorder radius="md" p="lg">
        <Stack>
          <Group justify="space-between">
            <Text fw={600}>Chỉ mục nội dung</Text>
            <Badge leftSection={<IconDatabase size={12} />} variant="light">
              {index.data?.embeddingModel ?? '—'}
            </Badge>
          </Group>
          <Text size="sm" c="dimmed">
            Hiện vật đang công khai và bài viết đã đăng được cắt đoạn và chuyển thành vector để tìm kiếm theo ý nghĩa.
            Tự chạy lúc 04:00 hằng ngày; bấm “Lập chỉ mục ngay” sau khi đăng nội dung mới. Chỉ đoạn thay đổi mới tốn
            lượt embed.
          </Text>
          <SimpleGrid cols={2}>
            {(['exhibit', 'post'] as const).map((type) => {
              const row = index.data?.summary.find((item) => item.sourceType === type);
              return (
                <Paper key={type} withBorder p="sm" radius="sm">
                  <Text size="xs" c="dimmed">
                    {type === 'exhibit' ? 'Hiện vật' : 'Bài viết'}
                  </Text>
                  <Text fw={600} fz="xl">
                    {row?.sources ?? 0}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {row?.chunks ?? 0} đoạn · {formatDateTime(row?.updatedAt)}
                  </Text>
                </Paper>
              );
            })}
          </SimpleGrid>
          {index.data?.lastError && (
            <Alert color="red" title="Lần lập chỉ mục gần nhất lỗi">
              {index.data.lastError}
            </Alert>
          )}
          {totalChunks === 0 && index.isSuccess && (
            <Alert color="blue">Chỉ mục đang trống — trợ lý sẽ trả lời “chưa có thông tin” cho mọi câu hỏi.</Alert>
          )}
          {canManage && (
            <Group justify="flex-end">
              <Button
                leftSection={<IconRefresh size={16} />}
                loading={rebuild.isPending || index.data?.running}
                disabled={!index.data?.embeddingConfigured}
                onClick={() => rebuild.mutate()}
              >
                Lập chỉ mục ngay
              </Button>
            </Group>
          )}
        </Stack>
      </Paper>
    </SimpleGrid>
  );
}
