import {
  Alert,
  Badge,
  Button,
  Card,
  Divider,
  Drawer,
  Flex,
  Grid,
  Group,
  Loader,
  Stack,
  Tabs,
  Text,
} from '@mantine/core';
import { IconAlertCircle, IconClock, IconCube, IconEye, IconPhoto } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import type { ExhibitDetail, RevisionMediaSlot } from '@/services/exhibits.service';
import { MediaPreview } from '@/shared/components/media/MediaPreview';
import {
  getDisplayText,
  getPreviewSlotMeta,
  PREVIEW_SLOTS,
  REVISION_STATE_COLOR,
  REVISION_STATE_LABEL,
} from './exhibitHelpers';
import { ExhibitHotspotsList } from './ExhibitHotspotsSection';

export function hasPreviewMedia(detail: ExhibitDetail | null | undefined): boolean {
  return PREVIEW_SLOTS.some(({ slot }) => Boolean(detail?.media?.[slot]));
}

/** Một slot media trong panel xem trước của drawer chi tiết. */
function PreviewSlot({ detail, slot, label }: { detail: ExhibitDetail; slot: RevisionMediaSlot; label: string }) {
  const meta = getPreviewSlotMeta(detail, slot);
  if (!meta) return null;
  const { media, subtitle, altText, unavailable, hasRights } = meta;
  return (
    <Card withBorder p="xs" radius="xs">
      <Group justify="space-between" mb={6} wrap="nowrap">
        <Stack gap={0}>
          <Text size="sm" fw={600}>{label}</Text>
          <Text size="xs" c="dimmed" lineClamp={1}>{media.originalName ?? media.id}</Text>
        </Stack>
        <Group gap={4} wrap="nowrap">
          {unavailable && (
            <Badge size="xs" color="red" variant="light">Không khả dụng</Badge>
          )}
          <Badge size="xs" variant="dot" color={hasRights ? 'teal' : 'orange'}>
            {hasRights ? 'Đủ quyền sử dụng' : 'Thiếu quyền sử dụng'}
          </Badge>
        </Group>
      </Group>
      <MediaPreview
        kind={media.kind}
        url={media.url}
        altText={altText}
        subtitleUrl={subtitle?.url ?? null}
        subtitleLang={slot === 'audioEn' ? 'en' : 'vi'}
        height={slot === 'model' ? 260 : 200}
      />
    </Card>
  );
}

export interface ExhibitDetailDrawerProps {
  opened: boolean;
  onClose: () => void;
  loading: boolean;
  detail: ExhibitDetail | null | undefined;
}

/** Drawer xem chi tiết hiện vật, media xem trước, lịch sử revision và danh sách điểm tương tác. */
export function ExhibitDetailDrawer({ opened, onClose, loading, detail }: ExhibitDetailDrawerProps) {
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      title={
        <Group gap="xs">
          <IconEye size={20} />
          <Text fw={700}>Chi tiết hiện vật & Lịch sử phiên bản</Text>
        </Group>
      }
      position="right"
      size="lg"
    >
      {loading && (
        <Flex justify="center" p="xl">
          <Loader size="md" />
        </Flex>
      )}

      {detail && (
        <Stack gap="md">
          <Card withBorder p="sm" radius="xs">
            <Group justify="space-between" mb="xs">
              <Text fw={700} size="md">
                {getDisplayText(detail.content.name, 'vi')}
              </Text>
              <Badge
                color={detail.status === 'published' ? 'teal' : 'gray'}
                variant="filled"
              >
                {detail.status === 'published' ? 'Đã xuất bản' : 'Bản nháp'}
              </Badge>
            </Group>

            <Text size="sm" c="dimmed" mb="xs">
              {getDisplayText(detail.content.description, 'vi') || 'Chưa có mô tả'}
            </Text>

            <Button
              component={Link}
              to={`/admin/exhibits/${detail.id}/preview`}
              size="xs"
              variant="light"
              leftSection={<IconCube size={14} />}
              mb="xs"
            >
              Xem trước 3D trong phòng trưng bày
            </Button>

            <Divider my="xs" />

            <Grid gutter="xs">
              <Grid.Col span={6}>
                <Text size="xs" c="dimmed">
                  Phòng:
                </Text>
                <Text size="xs" fw={600}>
                  {detail.room?.name ?? detail.roomId}
                </Text>
              </Grid.Col>
              <Grid.Col span={6}>
                <Text size="xs" c="dimmed">
                  Trạng thái duyệt:
                </Text>
                <Badge
                  size="xs"
                  color={REVISION_STATE_COLOR[detail.revisionState]}
                >
                  {REVISION_STATE_LABEL[detail.revisionState]}
                </Badge>
              </Grid.Col>
              <Grid.Col span={6}>
                <Text size="xs" c="dimmed">
                  Phiên bản hiện vật:
                </Text>
                <Text size="xs" fw={600}>
                  v{detail.version} (Bản #{detail.currentRevisionNo})
                </Text>
              </Grid.Col>
              <Grid.Col span={6}>
                <Text size="xs" c="dimmed">
                  Số Hotspots:
                </Text>
                <Text size="xs" fw={600}>
                  {detail.hotspotsCount} điểm tương tác
                </Text>
              </Grid.Col>
            </Grid>
          </Card>

          <Tabs defaultValue="media">
            <Tabs.List mb="xs">
              <Tabs.Tab value="media" leftSection={<IconPhoto size={14} />}>
                Media & xem trước
              </Tabs.Tab>
              <Tabs.Tab value="revisions" leftSection={<IconClock size={14} />}>
                Lịch sử Revisions ({detail.revisions.length})
              </Tabs.Tab>
              <Tabs.Tab value="hotspots">
                Hotspots ({detail.hotspots.length})
              </Tabs.Tab>
            </Tabs.List>

            <Tabs.Panel value="media">
              {hasPreviewMedia(detail) ? (
                <Stack gap="xs">
                  <Text size="xs" c="dimmed">
                    Xem trước theo bản nội dung đang hiển thị (cả bản nháp). Liên kết đã ký, hết hạn sau ít phút —
                    mở lại chi tiết để làm mới.
                  </Text>
                  {PREVIEW_SLOTS.map(({ slot, label }) => (
                    <PreviewSlot key={slot} detail={detail} slot={slot} label={label} />
                  ))}
                </Stack>
              ) : (
                <Text size="sm" c="dimmed" p="md" ta="center">
                  Hiện vật chưa gắn media nào. Sửa hiện vật → tab “Media & thuyết minh” để gắn.
                </Text>
              )}
            </Tabs.Panel>

            <Tabs.Panel value="revisions">
              <Stack gap="xs">
                {detail.revisions.map((rev) => (
                  <Card key={rev.id} withBorder p="xs" radius="xs">
                    <Group justify="space-between" mb={4}>
                      <Group gap="xs">
                        <Badge size="sm" variant="outline" color="dark">
                          Bản #{rev.revisionNo}
                        </Badge>
                        <Badge
                          size="sm"
                          color={REVISION_STATE_COLOR[rev.state]}
                          variant="light"
                        >
                          {REVISION_STATE_LABEL[rev.state]}
                        </Badge>
                      </Group>
                      <Text size="xs" c="dimmed">
                        {new Date(rev.createdAt).toLocaleDateString('vi-VN')}
                      </Text>
                    </Group>

                    <Text size="xs" c="dimmed">
                      Người tạo: {rev.createdBy?.name || rev.createdById}
                    </Text>

                    {rev.reviewedBy && (
                      <Text size="xs" c="dimmed">
                        Người duyệt: {rev.reviewedBy.name} (
                        {rev.reviewedAt
                          ? new Date(rev.reviewedAt).toLocaleDateString('vi-VN')
                          : ''}
                        )
                      </Text>
                    )}

                    {rev.reason && (
                      <Alert
                        icon={<IconAlertCircle size={14} />}
                        color="red"
                        variant="light"
                        p="xs"
                        mt="xs"
                      >
                        <Text size="xs">Lý do từ chối: {rev.reason}</Text>
                      </Alert>
                    )}
                  </Card>
                ))}
              </Stack>
            </Tabs.Panel>

            <Tabs.Panel value="hotspots">
              <ExhibitHotspotsList hotspots={detail.hotspots} />
            </Tabs.Panel>
          </Tabs>
        </Stack>
      )}
    </Drawer>
  );
}
