import type { ReactNode } from 'react';
import { Paper, Skeleton, Stack, Text } from '@mantine/core';

export interface ChartCardProps {
  title: string;
  description?: string;
  height?: number;
  loading?: boolean;
  /** Dữ liệu rỗng → hiện trạng thái trống thay vì vẽ biểu đồ trắng. */
  empty?: boolean;
  /** Biểu đồ SVG (DonutChart, BarChart, ComboChart…) nhận cùng `height`. */
  children: ReactNode;
}

/**
 * Khung thẻ biểu đồ dùng chung: tiêu đề + mô tả, skeleton khi loading và trạng thái trống.
 * Mọi biểu đồ Dashboard đặt bên trong thẻ này.
 */
export function ChartCard({ title, description, height = 300, loading, empty, children }: ChartCardProps) {
  return (
    <Paper withBorder radius="md" p="md">
      <Stack gap={2} mb="sm">
        <Text fw={600}>{title}</Text>
        {description && (
          <Text size="xs" c="dimmed">
            {description}
          </Text>
        )}
      </Stack>

      {loading ? (
        <Skeleton height={height} radius="md" />
      ) : empty ? (
        <Stack align="center" justify="center" h={height}>
          <Text c="dimmed" size="sm">
            Chưa có dữ liệu để hiển thị
          </Text>
        </Stack>
      ) : (
        children
      )}
    </Paper>
  );
}
