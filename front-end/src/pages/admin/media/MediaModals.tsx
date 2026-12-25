import { Alert, Button, Drawer, Flex, Modal, Stack, Text, Textarea, TextInput } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import { formatBytes } from '@/helpers/mediaLibrary';
import { MEDIA_KIND_LABEL, type MediaItem } from '@/services/media.service';
import { MediaPreview } from '@/shared/components/media/MediaPreview';
import type { MetadataFormValues } from './mediaHelpers';

export interface MediaModalsProps {
  previewing: MediaItem | null;
  onClosePreview: () => void;
  editing: MediaItem | null;
  onCloseEdit: () => void;
  form: UseFormReturnType<MetadataFormValues>;
  isSaving: boolean;
  onSaveMetadata: (id: string, values: MetadataFormValues) => void;
}

/** Modal xem trước media và Drawer chỉnh sửa mô tả/quyền sử dụng (FR-97). */
export function MediaModals({
  previewing,
  onClosePreview,
  editing,
  onCloseEdit,
  form,
  isSaving,
  onSaveMetadata,
}: MediaModalsProps) {
  return (
    <>
      <Modal
        opened={!!previewing}
        onClose={onClosePreview}
        title={previewing?.originalName ?? 'Xem trước media'}
        size="lg"
      >
        {previewing && (
          <Stack gap="sm">
            <MediaPreview kind={previewing.kind} url={previewing.url} altText={previewing.altText} height={360} />
            <Text size="xs" c="dimmed">
              {MEDIA_KIND_LABEL[previewing.kind]} · {formatBytes(previewing.sizeBytes)} · SHA-256{' '}
              {previewing.checksumSha256.slice(0, 12)}…
            </Text>
          </Stack>
        )}
      </Modal>

      <Drawer
        opened={!!editing}
        onClose={onCloseEdit}
        title={<Text fw={700}>Thông tin media</Text>}
        position="right"
        size="md"
      >
        {editing && (
          <form onSubmit={form.onSubmit((values) => onSaveMetadata(editing.id, values))}>
            <Stack gap="sm">
              <MediaPreview kind={editing.kind} url={editing.url} altText={editing.altText} height={200} />
              <Text size="xs" c="dimmed">
                {editing.originalName} · {MEDIA_KIND_LABEL[editing.kind]} · {formatBytes(editing.sizeBytes)}
              </Text>
              <Alert variant="light" color="blue" p="xs">
                <Text size="xs">
                  Nguồn, tác giả và giấy phép là bắt buộc trước khi gửi duyệt hiện vật dùng media này (FR-97). Tệp đã
                  tải lên không thể thay thế — muốn đổi tệp, hãy tải lên media mới.
                </Text>
              </Alert>
              <TextInput label="Mô tả ngắn (alt text chung)" maxLength={240} {...form.getInputProps('altText')} />
              <TextInput
                label="Nguồn"
                placeholder="Ví dụ: Bảo tàng Lịch sử Quốc gia"
                maxLength={500}
                {...form.getInputProps('source')}
              />
              <TextInput label="Tác giả" maxLength={200} {...form.getInputProps('author')} />
              <Textarea
                label="Giấy phép / điều kiện sử dụng"
                placeholder="Ví dụ: CC BY 4.0, hoặc 'Đã được bảo tàng cho phép sử dụng trên web'"
                autosize
                minRows={2}
                maxLength={1000}
                {...form.getInputProps('license')}
              />
              <Flex justify="flex-end" gap="sm" mt="sm">
                <Button variant="default" onClick={onCloseEdit}>
                  Hủy
                </Button>
                <Button type="submit" loading={isSaving}>
                  Lưu
                </Button>
              </Flex>
            </Stack>
          </form>
        )}
      </Drawer>
    </>
  );
}
