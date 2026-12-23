import { Group, Text } from '@mantine/core';

export interface LegendItem {
  label: string;
  color: string;
  /** Phần chữ phụ sau nhãn, ví dụ "3 (60%)". */
  detail?: string;
  /** Kiểu ký hiệu: ô vuông (cột/lát) hoặc gạch (đường). */
  shape?: 'square' | 'line';
}

/** Chú giải HTML dưới biểu đồ: dễ đọc, xuống dòng tự nhiên và trình đọc màn hình đọc được. */
export function ChartLegend({ items }: { items: LegendItem[] }) {
  return (
    <Group component="ul" gap="md" justify="center" mt="xs" p={0} style={{ listStyle: 'none' }}>
      {items.map((item) => (
        <Group component="li" key={item.label} gap={6} wrap="nowrap">
          <span
            aria-hidden
            style={{
              display: 'inline-block',
              width: item.shape === 'line' ? 14 : 10,
              height: item.shape === 'line' ? 3 : 10,
              borderRadius: 2,
              background: item.color,
            }}
          />
          <Text size="sm">
            {item.label}
            {item.detail && (
              <Text span c="dimmed" size="sm">
                {' · '}
                {item.detail}
              </Text>
            )}
          </Text>
        </Group>
      ))}
    </Group>
  );
}
