import { useRef, useState } from 'react';
import { useForm } from '@mantine/form';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import { uploadSizeError } from '@/helpers/mediaLibrary';
import type { MediaItem, MediaKind, MediaProcessingState } from '@/services/media.service';
import { mediaService } from '@/services/media.service';
import { useBulkDelete, useBulkRestore } from '@/shared/hooks/useBulkDelete';
import { useRowSelection } from '@/shared/hooks/useRowSelection';
import { confirmAction, notify } from '@/shared/components/feedback';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { StorageQuotaBar } from '@/components/cms/StorageQuotaBar';
import {
  buildMediaListParams,
  buildMediaUpdateInput,
  createInitialMediaMetadataValues,
  MEDIA_METADATA_VALIDATORS,
  toMediaMetadataValues,
  type MetadataFormValues,
} from './media/mediaHelpers';
import { MediaListSection } from './media/MediaListSection';
import { MediaModals } from './media/MediaModals';
import { MediaUploadCard } from './media/MediaUploadCard';

/** Thư viện media CMS: upload qua pipeline kiểm định dạng, sửa quyền sử dụng, xem trước, xóa theo BR-21. */
export function MediaPage() {
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const resetUploadRef = useRef<() => void>(null);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<MediaKind | null>(null);
  const [stateFilter, setStateFilter] = useState<MediaProcessingState | null>(null);
  // Mục Đã xóa (thùng rác): xem và khôi phục media đã xóa mềm (file vẫn được giữ).
  const [trash, setTrash] = useState(false);

  const [uploadKind, setUploadKind] = useState<MediaKind>('image');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [previewing, setPreviewing] = useState<MediaItem | null>(null);
  const [editing, setEditing] = useState<MediaItem | null>(null);

  const mediaQuery = useQuery({
    queryKey: ['admin-media', page, search, kindFilter, stateFilter, trash],
    queryFn: () =>
      mediaService.list(buildMediaListParams({ page, search, kindFilter, stateFilter, trash })),
    placeholderData: keepPreviousData,
  });

  const form = useForm<MetadataFormValues>({
    initialValues: createInitialMediaMetadataValues(),
    validate: MEDIA_METADATA_VALIDATORS,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-media'] });
  const selection = useRowSelection(`${page}|${search}|${kindFilter ?? ''}|${stateFilter ?? ''}|${trash}`);
  const nameOf = (id: string) => mediaQuery.data?.items.find((media) => media.id === id)?.originalName ?? undefined;
  // Media đang được dùng (BR-21) chỉ back-end biết: không khóa trước, lý do hiện trong danh sách bị chặn.
  const bulk = useBulkDelete({
    removeMany: mediaService.removeMany, noun: 'media', nameOf, onSuccess: selection.clear, onSettled: invalidate,
  });
  const restore = useBulkRestore({
    restoreMany: mediaService.restoreMany, noun: 'media', nameOf, onSuccess: selection.clear, onSettled: invalidate,
  });
  const bulkAction = trash ? restore : bulk;

  const openEdit = (media: MediaItem) => {
    setEditing(media);
    form.setValues(toMediaMetadataValues(media));
    form.resetDirty();
  };

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      mediaService.upload(file, { kind: uploadKind, onProgress: setUploadProgress }),
    onMutate: () => {
      setUploadError(null);
      setUploadProgress(0);
    },
    onSuccess: (media) => {
      notify.success(`Đã tải lên "${media.originalName ?? media.id}". Hãy bổ sung nguồn, tác giả và giấy phép.`);
      void invalidate();
      openEdit(media);
    },
    onError: (err) => {
      // 413 (quá dung lượng), 422 (sai định dạng / bị cách ly): back-end trả thông điệp cụ thể.
      setUploadError(err instanceof ApiException ? err.message : 'Tải lên thất bại, vui lòng thử lại');
    },
    onSettled: () => {
      setUploadProgress(null);
      resetUploadRef.current?.();
    },
  });

  const saveMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: MetadataFormValues }) =>
      mediaService.update(id, buildMediaUpdateInput(values)),
    onSuccess: () => {
      notify.success('Đã lưu thông tin media');
      setEditing(null);
      void invalidate();
    },
    onError: (err) => {
      if (err instanceof ApiException) form.setErrors(err.fieldErrors);
      notify.error(err instanceof Error ? err.message : 'Lưu thông tin media thất bại');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => mediaService.delete(id),
    onSuccess: async () => {
      notify.success('Đã xóa media');
      await invalidate();
      titleRef.current?.focus();
    },
    onError: (err) => {
      // 409 (BR-21): media đang được hiện vật đã xuất bản / bản chờ duyệt sử dụng.
      notify.error(err instanceof Error ? err.message : 'Xóa media thất bại');
    },
  });

  const handleFile = (file: File | null) => {
    if (!file) return;
    const sizeError = uploadSizeError(file.size, uploadKind);
    if (sizeError) {
      setUploadError(sizeError);
      resetUploadRef.current?.();
      return;
    }
    uploadMutation.mutate(file);
  };

  const handleDelete = (media: MediaItem) => {
    confirmAction({
      message: `Xóa "${media.originalName ?? media.id}"? Media đang được hiện vật đã xuất bản hoặc bản chờ duyệt sử dụng sẽ không xóa được.`,
      danger: true,
      confirmLabel: 'Xóa media',
      onConfirm: () => deleteMutation.mutate(media.id),
    });
  };

  return (
    <>
      <PageHeader
        titleRef={titleRef}
        title="Media"
        description="Thư viện model 3D, ảnh, audio thuyết minh và phụ đề dùng cho hiện vật"
      />

      <StorageQuotaBar />

      <MediaUploadCard
        uploadKind={uploadKind}
        onUploadKindChange={setUploadKind}
        onFile={handleFile}
        resetUploadRef={resetUploadRef}
        isUploading={uploadMutation.isPending}
        uploadProgress={uploadProgress}
        uploadError={uploadError}
        onDismissError={() => setUploadError(null)}
      />

      <MediaListSection
        search={search}
        onSearchChange={(value) => { setSearch(value); setPage(1); }}
        kindFilter={kindFilter}
        onKindFilterChange={(value) => { setKindFilter(value); setPage(1); }}
        stateFilter={stateFilter}
        onStateFilterChange={(value) => { setStateFilter(value); setPage(1); }}
        trash={trash}
        onTrashChange={(value) => { setTrash(value); setPage(1); }}
        items={mediaQuery.data?.items ?? []}
        total={mediaQuery.data?.total ?? 0}
        page={page}
        loading={mediaQuery.isLoading}
        onPageChange={setPage}
        actions={{
          onPreview: setPreviewing,
          onEdit: openEdit,
          onDelete: handleDelete,
          onRestoreSingle: (id) => restore.confirmRestore([id]),
        }}
        selectedIds={selection.selectedIds}
        onSelectedIdsChange={selection.setSelectedIds}
        onClearSelection={selection.clear}
        bulkPending={bulkAction.isPending}
        bulkFailures={bulkAction.failures}
        onDismissBulkFailures={bulkAction.dismissFailures}
        onBulkAction={() => (trash ? restore.confirmRestore : bulk.confirmDelete)(selection.selectedIds)}
        isRestorePending={restore.isPending}
      />

      <MediaModals
        previewing={previewing}
        onClosePreview={() => setPreviewing(null)}
        editing={editing}
        onCloseEdit={() => setEditing(null)}
        form={form}
        isSaving={saveMutation.isPending}
        onSaveMetadata={(id, values) => saveMutation.mutate({ id, values })}
      />
    </>
  );
}
