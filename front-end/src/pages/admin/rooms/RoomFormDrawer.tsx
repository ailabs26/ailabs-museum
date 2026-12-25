import { Button, Drawer, Group, Select, Stack, Text, Textarea, TextInput } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import { IconAlertCircle } from '@tabler/icons-react';
import { RoomTranslationsFields } from '@/components/cms/RoomTranslationsFields';
import type { RoomRow, RoomStatus } from '@/services/rooms.service';
import { STATUS_FORM_OPTIONS, type RoomFormValues } from './roomHelpers';

export interface RoomFormDrawerProps {
  opened: boolean;
  onClose: () => void;
  editing: RoomRow | null;
  form: UseFormReturnType<RoomFormValues>;
  isSaving: boolean;
  onNameChange: (name: string) => void;
  onSlugChange: (slug: string) => void;
  onSubmit: (values: RoomFormValues) => void;
}

/** Drawer tạo mới / cập nhật thông tin phòng trưng bày, bản dịch đa ngôn ngữ và lưu ý BR-20. */
export function RoomFormDrawer({
  opened,
  onClose,
  editing,
  form,
  isSaving,
  onNameChange,
  onSlugChange,
  onSubmit,
}: RoomFormDrawerProps) {
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      title={
        <Text fw={700} size="lg">
          {editing ? 'Cập nhật phòng trưng bày' : 'Tạo phòng trưng bày mới'}
        </Text>
      }
      position="right"
      size="md"
    >
      <form onSubmit={form.onSubmit(onSubmit)}>
        <Stack gap="md">
          <TextInput
            label="Tên phòng"
            data-autofocus
            placeholder="Ví dụ: Phòng Khám Phá Văn Hóa Đông Sơn"
            required
            value={form.values.name}
            onChange={(e) => onNameChange(e.currentTarget.value)}
            error={form.errors.name}
          />

          <TextInput
            label="Slug (Định danh URL)"
            placeholder="vi-du: phong-kham-pha"
            required
            disabled={Boolean(editing)}
            value={form.values.slug}
            onChange={(e) => onSlugChange(e.currentTarget.value)}
            error={form.errors.slug}
            description={
              editing
                ? 'Slug là định danh cố định (bất biến) của phòng, không thể chỉnh sửa.'
                : 'Dùng cho đường dẫn 3D Canvas (/rooms/:slug). Tự động tạo từ tên phòng nếu không can thiệp.'
            }
          />

          <Textarea
            label="Mô tả phòng"
            placeholder="Nhập nội dung giới thiệu ngắn về chủ đề và không gian trưng bày..."
            rows={4}
            value={form.values.description}
            onChange={(e) => form.setFieldValue('description', e.currentTarget.value)}
            error={form.errors.description}
          />

          <RoomTranslationsFields
            source={{ name: form.values.name, description: form.values.description }}
            getInputProps={form.getInputProps}
          />

          {editing && (
            <Select
              label="Trạng thái hoạt động"
              data={STATUS_FORM_OPTIONS}
              value={form.values.status}
              onChange={(val) => form.setFieldValue('status', (val as RoomStatus) ?? 'active')}
              required
              description="Phòng ở trạng thái lưu trữ sẽ bị ẩn khỏi khách tham quan 3D."
            />
          )}

          {editing && editing.exhibitsCount > 0 && (
            <Group gap="xs" p="xs" bg="blue.0" style={{ borderRadius: 6 }}>
              <IconAlertCircle size={18} color="var(--mantine-color-blue-6)" />
              <Text size="xs" c="blue.8">
                Phòng này hiện đang chứa <b>{editing.exhibitsCount} hiện vật</b>. Để xóa phòng, trước hết bạn cần gỡ
                hoặc di chuyển các hiện vật này theo quy tắc BR-20.
              </Text>
            </Group>
          )}

          <Group justify="flex-end" mt="xl">
            <Button variant="default" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" loading={isSaving}>
              {editing ? 'Lưu thay đổi' : 'Tạo phòng'}
            </Button>
          </Group>
        </Stack>
      </form>
    </Drawer>
  );
}
