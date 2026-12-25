import { useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Code,
  Drawer,
  Group,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { IconFileTypeCsv } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { aiService, type AiAnswerStatus, type AiQuestionRow } from '@/services/ai.service';
import { Column, DataTable } from '@/shared/components/data/DataTable';
import {
  buildQuestionFilters,
  formatDateTime,
  formatLatencySeconds,
  STATUS_LABEL,
  useExport,
} from './aiAssistantHelpers';

export function buildQuestionColumns(): Column<AiQuestionRow>[] {
  return [
    {
      key: 'time',
      header: 'Thời điểm',
      width: 150,
      render: (row) => <Text size="xs">{formatDateTime(row.createdAt)}</Text>,
    },
    {
      key: 'question',
      header: 'Câu hỏi',
      render: (row) => (
        <Text size="sm" lineClamp={2}>
          {row.question}
        </Text>
      ),
    },
    {
      key: 'status',
      header: 'Kết quả',
      width: 150,
      render: (row) => (
        <Badge variant="light" color={STATUS_LABEL[row.status].color}>
          {STATUS_LABEL[row.status].label}
        </Badge>
      ),
    },
    { key: 'locale', header: 'NN', width: 50, render: (row) => row.locale.toUpperCase() },
    {
      key: 'tokens',
      header: 'Token',
      align: 'right',
      width: 80,
      render: (row) => row.promptTokens + row.completionTokens || '—',
    },
    {
      key: 'latency',
      header: 'Trễ',
      align: 'right',
      width: 70,
      render: (row) => (row.latencyMs ? formatLatencySeconds(row.latencyMs) : '—'),
    },
  ];
}

/** Nội dung chi tiết một câu hỏi trong drawer (câu hỏi, câu trả lời, lỗi, nguồn trích dẫn và thông số). */
export function QuestionDetailContent({ detail }: { detail: AiQuestionRow }) {
  return (
    <Stack>
      <Group gap="xs">
        <Badge variant="light" color={STATUS_LABEL[detail.status].color}>
          {STATUS_LABEL[detail.status].label}
        </Badge>
        <Text size="xs" c="dimmed">
          {formatDateTime(detail.createdAt)} · {detail.locale.toUpperCase()}
        </Text>
      </Group>
      <div>
        <Text size="xs" c="dimmed">
          Câu hỏi
        </Text>
        <Text style={{ whiteSpace: 'pre-wrap' }}>{detail.question}</Text>
      </div>
      {detail.answer && (
        <div>
          <Text size="xs" c="dimmed">
            Câu trả lời
          </Text>
          <Text style={{ whiteSpace: 'pre-wrap' }}>{detail.answer}</Text>
        </div>
      )}
      {detail.error && (
        <Alert color="red" title="Lỗi">
          {detail.error}
        </Alert>
      )}
      {detail.sources.length > 0 && (
        <div>
          <Text size="xs" c="dimmed" mb={4}>
            Nguồn (điểm liên quan)
          </Text>
          <Stack gap={4}>
            {detail.sources.map((source, index) => (
              <Text key={`${source.type}:${source.id}`} size="sm">
                [{index + 1}]{' '}
                <Link to={source.url} target="_blank">
                  {source.title}
                </Link>{' '}
                · {source.score.toFixed(3)}
              </Text>
            ))}
          </Stack>
        </div>
      )}
      <SimpleGrid cols={2}>
        <Text size="sm">
          Model: <Code>{detail.model ?? '—'}</Code>
        </Text>
        <Text size="sm">Nhà cung cấp: {detail.providerName ?? '—'}</Text>
        <Text size="sm">
          Token: {detail.promptTokens} vào · {detail.completionTokens} ra
        </Text>
        <Text size="sm">Độ trễ: {detail.latencyMs} ms</Text>
        <Text size="sm">Điểm cao nhất: {detail.topScore?.toFixed(3) ?? '—'}</Text>
        <Text size="sm">Trang: {detail.scopeType ? `${detail.scopeType} · ${detail.scopeId}` : '—'}</Text>
      </SimpleGrid>
    </Stack>
  );
}

/** Tab Lịch sử câu hỏi: tìm kiếm, lọc theo kết quả, xuất CSV và xem chi tiết câu hỏi. */
export function QuestionsTab() {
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
  const columns = buildQuestionColumns();

  return (
    <Stack>
      <Group justify="space-between" align="flex-end">
        <Group align="flex-end">
          <TextInput
            label="Tìm trong câu hỏi"
            value={search}
            w={260}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
              setPage(1);
            }}
          />
          <Select
            label="Kết quả"
            clearable
            placeholder="Tất cả"
            w={200}
            value={status}
            data={Object.entries(STATUS_LABEL).map(([value, item]) => ({ value, label: item.label }))}
            onChange={(value) => {
              setStatus(value as AiAnswerStatus | null);
              setPage(1);
            }}
          />
        </Group>
        <Button
          variant="default"
          leftSection={<IconFileTypeCsv size={16} />}
          loading={exportCsv.isPending}
          onClick={() => exportCsv.mutate(undefined)}
        >
          Xuất CSV
        </Button>
      </Group>
      <Text size="xs" c="dimmed">
        Nhật ký không lưu IP hay thông tin định danh của khách. Xuất CSV theo bộ lọc hiện tại, tối đa 50.000 dòng.
      </Text>
      <DataTable
        columns={columns}
        data={list.data?.items ?? []}
        rowKey={(row) => row.id}
        loading={list.isLoading}
        onRowClick={setDetail}
        minWidth={820}
        page={page}
        pageSize={20}
        total={list.data?.total ?? 0}
        onPageChange={setPage}
        emptyText="Chưa có câu hỏi nào."
      />
      <Drawer opened={!!detail} onClose={() => setDetail(null)} position="right" size="lg" title="Chi tiết câu hỏi">
        {detail && <QuestionDetailContent detail={detail} />}
      </Drawer>
    </Stack>
  );
}
