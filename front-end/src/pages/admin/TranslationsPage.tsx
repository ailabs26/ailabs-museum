import { useEffect, useState } from 'react';
import {
  Alert, Badge, Button, Drawer, Group, Loader, Paper, RingProgress,
  Select, SimpleGrid, Stack, Switch, Text, Textarea, TextInput, Tooltip,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDebouncedValue, useDisclosure } from '@mantine/hooks';
import {
  IconAlertCircle, IconCheck, IconChevronLeft, IconChevronRight, IconLanguage, IconPlus, IconRefresh,
  IconSearch, IconTrash,
} from '@tabler/icons-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useAuth } from '@/core/auth/use-auth';
import { PERMISSIONS } from '@/core/auth/permissions';
import {
  CATEGORY_LABELS, LOCALES, SOURCE_LOCALE, TARGET_LOCALES,
  translationsService, type TranslationCategory, type TranslationEntry, type TranslationPage,
} from '@/services/translations.service';
import { EmptyState } from '@/shared/components/data/EmptyState';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { confirmAction } from '@/shared/components/feedback/confirm';
import { notify } from '@/shared/components/feedback/notify';

const CATEGORY_OPTIONS = (Object.entries(CATEGORY_LABELS) as [TranslationCategory, string][])
  .map(([value, label]) => ({ value, label }));

const PAGE_SIZE = 20;

/** Trang nhập bản dịch đa ngôn ngữ song song cho CMS. */
export function TranslationsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.TRANSLATION_MANAGE);
  const queryClient = useQueryClient();

  const [activeLocale, setActiveLocale] = useState(TARGET_LOCALES[0]?.code ?? 'en');
  const [category, setCategory] = useState<TranslationCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch] = useDebouncedValue(search.trim(), 300);
  // Chỉ chuỗi chưa dịch ở ngôn ngữ đích đang chọn (lọc ở BE, cùng định nghĩa với thẻ tiến độ).
  const [onlyMissing, setOnlyMissing] = useState(false);
  const missing = onlyMissing ? activeLocale : undefined;
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [drawerOpened, drawer] = useDisclosure(false);

  // Phân trang keyset: ngăn xếp cursor đã đi qua (phần tử cuối = trang hiện tại). Gắn với bộ lọc
  // (đã debounce) nên ngăn xếp cũ không áp nhầm cho bộ lọc mới; đổi bộ lọc còn xóa ngăn xếp (`resetPaging`)
  // để quay lại bộ lọc cũ cũng bắt đầu từ trang đầu.
  const filterKey = `${category}|${debouncedSearch}|${missing ?? ''}`;
  const [paging, setPaging] = useState<{ key: string; stack: (string | null)[] }>({ key: filterKey, stack: [null] });
  const stack = paging.key === filterKey ? paging.stack : [null];
  const cursor = stack[stack.length - 1];
  const pageNumber = stack.length;

  const listKey: QueryKey = ['translations', 'list', { cursor, category, q: debouncedSearch, missing }];
  const query = useQuery({
    queryKey: listKey,
    queryFn: () => translationsService.list({
      limit: PAGE_SIZE,
      cursor: cursor ?? undefined,
      category: category === 'all' ? undefined : category,
      q: debouncedSearch || undefined,
      missing,
    }),
    placeholderData: keepPreviousData,
  });
  const statsQuery = useQuery({ queryKey: ['translations', 'stats'], queryFn: () => translationsService.stats() });

  const entries = query.data?.items;
  const nextCursor = query.data?.nextCursor ?? null;

  // Khởi tạo bản nháp cho ngôn ngữ đang chọn mỗi khi dữ liệu trang hoặc ngôn ngữ đổi.
  useEffect(() => {
    const next: Record<string, string> = {};
    for (const entry of entries ?? []) next[entry.id] = entry.values[activeLocale] ?? '';
    setDrafts(next);
  }, [entries, activeLocale]);

  const resetPaging = () => setPaging((prev) => ({ ...prev, stack: [null] }));

  const goToPage = (nextStack: (string | null)[]) => {
    setPaging({ key: filterKey, stack: nextStack });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveMutation = useMutation({
    // `key` đi kèm biến: người dùng có thể đã sang trang khác trước khi request lưu xong.
    mutationFn: ({ id, value }: { id: string; value: string; key: QueryKey }) =>
      translationsService.updateValues(id, { [activeLocale]: value }),
    onSuccess: (saved, { key }) => {
      // Chỉ thay đúng mục vừa lưu trong cache trang, không tải lại cả trang; tiến độ thì tính lại ở BE.
      queryClient.setQueryData<TranslationPage>(key, (old) => old && ({
        ...old, items: old.items.map((item) => (item.id === saved.id ? saved : item)),
      }));
      void queryClient.invalidateQueries({ queryKey: ['translations', 'stats'] });
      notify.success('Đã lưu bản dịch', 'Cập nhật');
    },
    onError: (error: Error) => notify.error(error.message),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => translationsService.remove(id),
    onSuccess: () => {
      // Xóa mục cuối cùng của một trang (không phải trang đầu) → lùi về trang trước.
      if ((entries?.length ?? 0) <= 1 && stack.length > 1) goToPage(stack.slice(0, -1));
      void queryClient.invalidateQueries({ queryKey: ['translations'] });
      notify.success('Đã xóa mục bản dịch');
    },
    onError: (error: Error) => notify.error(error.message),
  });

  const activeMeta = LOCALES.find((locale) => locale.code === activeLocale);
  const stats = statsQuery.data;

  function commit(entry: TranslationEntry) {
    const value = (drafts[entry.id] ?? '').trim();
    if (value === (entry.values[activeLocale] ?? '')) return; // không đổi → bỏ qua
    saveMutation.mutate({ id: entry.id, value, key: listKey });
  }

  return (
    <>
      <PageHeader
        title="Bản dịch đa ngôn ngữ"
        description="Nhập và đối chiếu bản dịch song song giữa ngôn ngữ nguồn (Tiếng Việt) và các ngôn ngữ đích."
        actions={canManage ? (
          <Button leftSection={<IconPlus size={16} />} onClick={drawer.open}>Thêm chuỗi dịch</Button>
        ) : undefined}
      />

      {/* Tổng quan tiến độ từng ngôn ngữ đích (BE tính trên toàn bảng) */}
      {/* 5 ngôn ngữ đích: lg đủ một hàng; nhỏ hơn thì 2–3 cột thay vì 4 (thẻ thứ 5 rơi lẻ xuống hàng riêng). */}
      <SimpleGrid cols={{ base: 2, sm: 3, lg: TARGET_LOCALES.length }} mb="lg">
        {TARGET_LOCALES.map((locale) => {
          const done = stats?.translated[locale.code] ?? 0;
          const total = stats?.total ?? 0;
          const percent = total > 0 ? Math.round((done / total) * 100) : 0;
          return (
            <Paper key={locale.code} withBorder radius="md" p="sm">
              <Group gap="sm" wrap="nowrap">
                <RingProgress
                  size={60} thickness={5}
                  sections={[{ value: percent, color: total > 0 && done === total ? 'teal' : 'blue' }]}
                  label={<Text ta="center" size="xs" fw={700}>{percent}%</Text>}
                />
                <div>
                  <Text size="sm" fw={600}>{locale.flag} {locale.label}</Text>
                  <Text size="xs" c="dimmed">{stats ? `${done}/${total} chuỗi` : '…'}</Text>
                </div>
              </Group>
            </Paper>
          );
        })}
      </SimpleGrid>

      <Group mb="md" gap="md" align="flex-end" wrap="wrap">
        <Select
          label="Ngôn ngữ đích" w={190} allowDeselect={false}
          leftSection={<IconLanguage size={16} />}
          data={TARGET_LOCALES.map((l) => ({ value: l.code, label: `${l.flag} ${l.label}` }))}
          value={activeLocale} onChange={(value) => {
            if (!value) return;
            setActiveLocale(value);
            if (onlyMissing) resetPaging();
          }}
        />
        <Select
          label="Phân loại" w={170} allowDeselect={false}
          data={[{ value: 'all', label: 'Tất cả' }, ...CATEGORY_OPTIONS]}
          value={category} onChange={(value) => {
            setCategory((value as TranslationCategory | 'all') ?? 'all');
            resetPaging();
          }}
        />
        <TextInput
          label="Tìm kiếm" flex={1} miw={200} leftSection={<IconSearch size={16} />}
          placeholder="namespace, ngữ cảnh hoặc nội dung nguồn…"
          value={search} onChange={(event) => {
            setSearch(event.currentTarget.value);
            resetPaging();
          }}
        />
        <Switch
          label={`Chỉ chuỗi còn thiếu ${activeMeta?.label ?? activeLocale}`}
          checked={onlyMissing} mb={8}
          onChange={(event) => {
            setOnlyMissing(event.currentTarget.checked);
            resetPaging();
          }}
        />
      </Group>

      {query.isLoading ? (
        <Group justify="center" py="xl" role="status" aria-label="Đang tải bản dịch"><Loader /></Group>
      ) : query.isError ? (
        <Alert color="red" title="Không tải được bản dịch" icon={<IconAlertCircle size={18} />}>
          <Button mt="sm" variant="light" color="red" leftSection={<IconRefresh size={16} />}
            onClick={() => void query.refetch()}>Thử lại</Button>
        </Alert>
      ) : !entries || entries.length === 0 ? (
        <EmptyState text={onlyMissing
          ? `Không còn chuỗi nào thiếu bản dịch ${activeMeta?.label ?? activeLocale} theo bộ lọc này.`
          : 'Không có chuỗi dịch phù hợp.'} />
      ) : (
        <>
          <Stack gap="sm" style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }} aria-busy={query.isFetching}>
            {entries.map((entry) => {
              const draft = drafts[entry.id] ?? '';
              const translated = draft.trim().length > 0;
              return (
                <Paper key={entry.id} withBorder radius="md" p="md">
                  <Group justify="space-between" mb="xs" wrap="nowrap">
                    <Group gap="xs" wrap="wrap">
                      <Badge variant="light">{CATEGORY_LABELS[entry.category]}</Badge>
                      <Text size="sm" ff="monospace" c="dimmed">{entry.namespace}</Text>
                      <Badge size="sm" variant="dot" color={translated ? 'teal' : 'gray'}>
                        {translated ? 'Đã dịch' : 'Thiếu'}
                      </Badge>
                    </Group>
                    {canManage && (
                      <Tooltip label="Xóa chuỗi">
                        <Button variant="subtle" color="red" size="compact-sm"
                          onClick={() => confirmAction({
                            danger: true, message: `Xóa chuỗi "${entry.namespace}"?`,
                            confirmLabel: 'Xóa', onConfirm: () => removeMutation.mutate(entry.id),
                          })}>
                          <IconTrash size={16} />
                        </Button>
                      </Tooltip>
                    )}
                  </Group>
                  <Text size="xs" c="dimmed" mb="sm">{entry.context}</Text>
                  <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                    <Textarea
                      label={`🇻🇳 ${LOCALES[0].label} (nguồn)`} autosize minRows={2} readOnly
                      value={entry.values[SOURCE_LOCALE] ?? ''} variant="filled"
                    />
                    <Textarea
                      label={`${activeMeta?.flag ?? ''} ${activeMeta?.label ?? activeLocale}`}
                      autosize minRows={2} readOnly={!canManage}
                      placeholder={canManage ? 'Nhập bản dịch…' : 'Bạn không có quyền chỉnh sửa'}
                      value={draft}
                      onChange={(event) => setDrafts((prev) => ({ ...prev, [entry.id]: event.currentTarget.value }))}
                      onBlur={() => canManage && commit(entry)}
                    />
                  </SimpleGrid>
                </Paper>
              );
            })}
          </Stack>

          {(pageNumber > 1 || nextCursor) && (
            <Group justify="space-between" mt="md">
              <Text size="sm" c="dimmed">Trang {pageNumber} · {entries.length} chuỗi</Text>
              <Group gap="xs">
                <Button variant="default" leftSection={<IconChevronLeft size={16} />}
                  disabled={pageNumber === 1} onClick={() => goToPage(stack.slice(0, -1))}>
                  Trước
                </Button>
                <Button variant="default" rightSection={<IconChevronRight size={16} />}
                  disabled={!nextCursor || query.isPlaceholderData}
                  onClick={() => nextCursor && goToPage([...stack, nextCursor])}>
                  Sau
                </Button>
              </Group>
            </Group>
          )}
        </>
      )}

      {canManage && <CreateTranslationDrawer opened={drawerOpened} onClose={drawer.close} />}
    </>
  );
}

function CreateTranslationDrawer({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const form = useForm({
    initialValues: { namespace: '', context: '', category: 'ui' as TranslationCategory, source: '' },
    validate: {
      namespace: (value) => (/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(value.trim()) ? null
        : 'Dùng dạng khóa như exhibit.ten-hien-vat.name'),
      source: (value) => (value.trim() ? null : 'Nhập nội dung nguồn tiếng Việt'),
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: typeof form.values) => translationsService.create({
      namespace: values.namespace.trim(),
      context: values.context.trim(),
      category: values.category,
      values: { [SOURCE_LOCALE]: values.source.trim() },
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['translations'] });
      notify.success('Đã thêm chuỗi dịch');
      form.reset();
      onClose();
    },
    onError: (error: Error) => notify.error(error.message),
  });

  return (
    <Drawer opened={opened} onClose={onClose} position="right" title="Thêm chuỗi dịch" size="md">
      <form onSubmit={form.onSubmit((values) => createMutation.mutate(values))}>
        <Stack>
          <TextInput label="Namespace (khóa)" placeholder="exhibit.ten-hien-vat.name"
            withAsterisk {...form.getInputProps('namespace')} />
          <Select label="Phân loại" allowDeselect={false} data={CATEGORY_OPTIONS}
            {...form.getInputProps('category')} />
          <TextInput label="Ngữ cảnh" placeholder="Gợi ý cho người dịch"
            {...form.getInputProps('context')} />
          <Textarea label="Nội dung nguồn (Tiếng Việt)" autosize minRows={3} withAsterisk
            {...form.getInputProps('source')} />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>Hủy</Button>
            <Button type="submit" loading={createMutation.isPending} leftSection={<IconCheck size={16} />}>
              Thêm
            </Button>
          </Group>
        </Stack>
      </form>
    </Drawer>
  );
}
