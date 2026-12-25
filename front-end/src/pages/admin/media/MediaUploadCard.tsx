import type { RefObject } from 'react';
import { Alert, Button, Card, FileButton, Group, Progress, Select, Text } from '@mantine/core';
import { IconAlertTriangle, IconUpload } from '@tabler/icons-react';
import { UploadDropzone } from '@/components/cms/UploadDropzone';
import { MEDIA_ACCEPT } from '@/helpers/mediaLibrary';
import { MEDIA_KIND_LABEL, type MediaKind } from '@/services/media.service';
import { KIND_OPTIONS } from './mediaHelpers';

export interface MediaUploadCardProps {
  uploadKind: MediaKind;
  onUploadKindChange: (kind: MediaKind) => void;
  onFile: (file: File | null) => void;
  resetUploadRef: RefObject<() => void>;
  isUploading: boolean;
  uploadProgress: number | null;
  uploadError: string | null;
  onDismissError: () => void;
}

/** Khu vực chọn loại, thả hoặc tải lên tệp media mới kèm thanh tiến độ và thông báo lỗi. */
export function MediaUploadCard({
  uploadKind,
  onUploadKindChange,
  onFile,
  resetUploadRef,
  isUploading,
  uploadProgress,
  uploadError,
  onDismissError,
}: MediaUploadCardProps) {
  return (
    <Card withBorder p="md" mb="md" radius="sm">
      <Text fw={600} size="sm" mb="xs">
        Tải lên media mới
      </Text>
      <Group align="flex-end" gap="sm">
        <Select
          label="Loại media"
          data={KIND_OPTIONS}
          value={uploadKind}
          onChange={(value) => value && onUploadKindChange(value as MediaKind)}
          allowDeselect={false}
          w={220}
        />
        <FileButton onChange={onFile} accept={MEDIA_ACCEPT[uploadKind]} resetRef={resetUploadRef}>
          {(props) => (
            <Button {...props} leftSection={<IconUpload size={16} />} loading={isUploading}>
              Chọn tệp & tải lên
            </Button>
          )}
        </FileButton>
        <Text size="xs" c="dimmed">
          GLB ≤ 10 MB (tài nguyên nhúng) · Ảnh JPEG/PNG/WebP ≤ 2 MB · MP3 ≤ 10 MB · WebVTT ≤ 1 MB
        </Text>
      </Group>
      <div style={{ marginTop: 12 }}>
        <UploadDropzone
          onFile={onFile}
          disabled={isUploading}
          hint={`Hoặc thả tệp ${MEDIA_KIND_LABEL[uploadKind]} (${MEDIA_ACCEPT[uploadKind]}) vào vùng này`}
        />
      </div>
      {uploadProgress !== null && (
        <Progress value={uploadProgress * 100} mt="sm" size="sm" animated aria-label="Tiến độ tải lên" />
      )}
      {uploadError && (
        <Alert
          mt="sm"
          color="red"
          variant="light"
          icon={<IconAlertTriangle size={16} />}
          withCloseButton
          onClose={onDismissError}
        >
          {uploadError}
        </Alert>
      )}
    </Card>
  );
}
