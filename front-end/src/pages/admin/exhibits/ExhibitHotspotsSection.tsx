import { Card, Code, Group, Stack, Text } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import { HotspotEditor } from '@/components/cms/HotspotEditor';
import { resolveBilingualText } from '@/helpers/exhibitHotspots';
import type { ExhibitDetail } from '@/services/exhibits.service';
import { sortExhibitHotspots, type ExhibitFormValues } from './exhibitHelpers';

export interface HotspotDisplayItem {
  id: string;
  orderNumber: number;
  title: string;
  body: string;
  coords: string;
}

/** Chuyển danh sách điểm tương tác của chi tiết hiện vật sang dữ liệu hiển thị đã sắp thứ tự. */
export function buildHotspotDisplayList(hotspots: ExhibitDetail['hotspots']): HotspotDisplayItem[] {
  return sortExhibitHotspots(hotspots).map((hs, index) => {
    const label = resolveBilingualText(hs.label);
    const body = resolveBilingualText(hs.body);
    return {
      id: hs.id,
      orderNumber: index + 1,
      title: label.vi || label.en,
      body: body.vi || body.en,
      coords: `x:${hs.position.x}, y:${hs.position.y}, z:${hs.position.z}`,
    };
  });
}

/** Danh sách điểm tương tác (hotspot) trong drawer xem chi tiết hiện vật. */
export function ExhibitHotspotsList({ hotspots }: { hotspots: ExhibitDetail['hotspots'] }) {
  const items = buildHotspotDisplayList(hotspots);
  if (items.length === 0) {
    return (
      <Text size="sm" c="dimmed" p="md" ta="center">
        Hiện vật chưa có điểm tương tác (hotspot) nào.
      </Text>
    );
  }
  return (
    <Stack gap="xs">
      {items.map((item) => (
        <Card key={item.id} withBorder p="xs" radius="xs">
          <Group justify="space-between" mb={2}>
            <Text size="xs" fw={600}>
              #{item.orderNumber}: {item.title}
            </Text>
            <Code fz="xs">{item.coords}</Code>
          </Group>
          <Text size="xs" c="dimmed">
            {item.body}
          </Text>
        </Card>
      ))}
    </Stack>
  );
}

/** Tab chỉnh sửa điểm tương tác trong drawer biểu mẫu hiện vật. */
export function ExhibitHotspotsFormSection({
  form,
  modelId,
}: {
  form: UseFormReturnType<ExhibitFormValues>;
  modelId: string | null;
}) {
  return <HotspotEditor form={form} modelId={modelId} ready />;
}
