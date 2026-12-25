import { useEffect, useRef, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Center,
  Code,
  Grid,
  Group,
  Menu,
  Pagination,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDisclosure } from '@mantine/hooks';
import {
  IconDownload,
  IconFileImport,
  IconEdit,
  IconEye,
  IconQrcode,
  IconEyeOff,
  IconLayoutGrid,
  IconListNumbers,
  IconPlus,
  IconSearch,
  IconSend,
  IconTable,
  IconTrash,
} from '@tabler/icons-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import type { Page } from '@/core/api/api-response';
import { mapExhibitErrors } from '@/helpers/exhibitFormErrors';
import type { ExhibitFormTab } from '@/helpers/exhibitFormErrors';
import { createDraftAutosaver, type AutosaveStatus, type DraftAutosaver } from '@/helpers/draftAutosave';
import { PERMISSIONS } from '@/core/auth/permissions';
import { useAuth } from '@/core/auth/use-auth';
import type {
  CreateExhibitInput,
  ExhibitDetail,
  ExhibitRow,
  UpdateExhibitInput,
} from '@/services/exhibits.service';
import { exhibitsService } from '@/services/exhibits.service';
import { TourOrderModal } from '@/components/cms/TourOrderModal';
import { ExhibitImportModal } from '@/components/cms/ExhibitImportModal';
import { saveBlob } from '@/helpers/saveBlob';
import { roomsService } from '@/services/rooms.service';
import { moderationService } from '@/services/moderation.service';
import {
  BulkActionBar, BulkDeleteFailures, Column, DataTable, RestoreRowButton, TrashToggle,
} from '@/shared/components/data';
import { formatDeletedAt } from '@/helpers/bulkDelete';
import { useBulkDelete, useBulkRestore } from '@/shared/hooks/useBulkDelete';
import { useRowSelection } from '@/shared/hooks/useRowSelection';
import { confirmAction, notify } from '@/shared/components/feedback';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { ExhibitQrModal, type ExhibitQrTarget } from '@/components/cms/ExhibitQrModal';
import {
  buildExhibitPayload,
  buildExhibitQrTarget,
  buildExhibitsExportParams,
  buildExhibitsListParams,
  createInitialExhibitFormValues,
  deletionBlock,
  EXHIBITS_PAGE_SIZE,
  formatRoomLabel,
  getDisplayText,
  getExhibitPublishBadge,
  REVISION_STATE_COLOR,
  REVISION_STATE_LABEL,
  STATUS_FILTER_OPTIONS,
  toExhibitFormValues,
  validateExhibitFormValues,
  type EditLoadState,
  type ExhibitFormValues,
  type ExhibitViewMode,
} from './exhibits/exhibitHelpers';
import { ExhibitDetailDrawer } from './exhibits/ExhibitDetailDrawer';
import { ExhibitFormDrawer } from './exhibits/ExhibitFormDrawer';

export function ExhibitsPage() {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const titleRef = useRef<HTMLHeadingElement>(null);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [roomFilter, setRoomFilter] = useState<string>('all');
  const [view, setView] = useState<ExhibitViewMode>('table');
  // Mục Đã xóa (thùng rác): xem và khôi phục hiện vật đã xóa mềm.
  const [trash, setTrash] = useState(false);

  const [editing, setEditing] = useState<ExhibitRow | null>(null);
  const [opened, drawer] = useDisclosure(false);
  const [formTab, setFormTab] = useState<ExhibitFormTab>('basic');
  const [editLoadState, setEditLoadState] = useState<EditLoadState>('ready');
  const editSessionRef = useRef(0);
  // VT-079: lưu nháp tự động của phiên sửa hiện tại (null khi tạo mới / không sửa được).
  const autosaveRef = useRef<DraftAutosaver<CreateExhibitInput> | null>(null);
  const [autosave, setAutosave] = useState<{ status: AutosaveStatus; savedAt: Date | null }>({ status: 'idle', savedAt: null });
  const actionRequestRef = useRef(0);
  const actionBusyRef = useRef(false);
  const [isActionBusy, setIsActionBusy] = useState(false);

  useEffect(() => () => { editSessionRef.current++; actionRequestRef.current++; autosaveRef.current?.dispose(); }, []);

  const [tourOrderOpened, tourOrder] = useDisclosure(false);
  const [importOpened, importModal] = useDisclosure(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<ExhibitQrTarget | null>(null);
  const [detailOpened, detailDrawer] = useDisclosure(false);

  const canCreate = hasPermission(PERMISSIONS.EXHIBIT_CREATE);
  const canUpdate = hasPermission(PERMISSIONS.EXHIBIT_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.EXHIBIT_UPDATE);
  const canSubmit = hasPermission(PERMISSIONS.REVISION_SUBMIT);
  const canHide = hasPermission(PERMISSIONS.REVISION_HIDE);

  // Danh sách phòng cho bộ lọc và form
  const roomsQuery = useQuery({
    queryKey: ['rooms-all-select'],
    queryFn: () => roomsService.list({ page: 1, pageSize: 100 }),
    staleTime: 5 * 60 * 1000,
  });

  const openQr = (exhibit: ExhibitRow) => {
    setQrTarget(buildExhibitQrTarget(exhibit, roomsQuery.data?.items));
  };

  const roomOptions = [
    { value: 'all', label: 'Tất cả phòng trưng bày' },
    ...(roomsQuery.data?.items.map((r) => ({
      value: r.id,
      label: `${r.name} (${r.slug})`,
    })) ?? []),
  ];

  const formRoomOptions =
    roomsQuery.data?.items.map((r) => ({
      value: r.id,
      label: `${r.name} (${r.slug})`,
    })) ?? [];

  const roomMap = new Map<string, string>(
    roomsQuery.data?.items.map((r) => [r.id, r.name]) ?? [],
  );
  // Danh sách phòng chỉ gồm phòng chưa xóa: hiện vật trong thùng rác có thể thuộc phòng đã xóa.
  const roomLabel = (roomId: string) => formatRoomLabel(roomId, roomMap, trash);

  const listParams = buildExhibitsListParams({ page, search, statusFilter, roomFilter, trash });
  const queryRoomId = listParams.roomId;

  // Danh sách hiện vật
  const exhibitsQuery = useQuery({
    queryKey: ['admin-exhibits', page, search, listParams.status, queryRoomId, trash],
    queryFn: () => exhibitsService.list(listParams),
    placeholderData: keepPreviousData,
  });

  // Task 38: xuất theo đúng bộ lọc đang xem (không phân trang, không gồm thùng rác).
  const exportMutation = useMutation({
    mutationFn: (format: 'csv' | 'json') =>
      exhibitsService.exportFile(buildExhibitsExportParams({ format, search, statusFilter, roomFilter })),
    onSuccess: ({ blob, filename }) => saveBlob(blob, filename),
    onError: (error: Error) => notify.error(error.message),
  });

  // Chi tiết 1 hiện vật khi xem
  const detailQuery = useQuery({
    queryKey: ['admin-exhibit-detail', detailId],
    queryFn: () => (detailId ? exhibitsService.get(detailId) : null),
    enabled: !!detailId && detailOpened,
  });

  const form = useForm<ExhibitFormValues>({
    validateInputOnBlur: ['scaleX', 'scaleY', 'scaleZ'],
    initialValues: createInitialExhibitFormValues(),
    validate: validateExhibitFormValues,
  });

  // Mở "Thêm hiện vật" trước khi danh sách phòng tải xong: chọn phòng đầu tiên khi có dữ liệu.
  const firstRoomId = roomsQuery.data?.items[0]?.id;
  useEffect(() => {
    if (opened && !editing && !form.values.roomId && firstRoomId) form.setFieldValue('roomId', firstRoomId);
    // form object ổn định; chỉ chạy lại khi drawer/phòng thay đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, editing, firstRoomId]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-exhibits'] });
    // Mọi chi tiết đã cache (drawer chi tiết, hotspot nạp cho form sửa) đều có thể đã cũ.
    queryClient.invalidateQueries({ queryKey: ['admin-exhibit-detail'] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ values, id }: { values: ExhibitFormValues; id: string | null; session: number }) => {
      if (editLoadState !== 'ready' || (editing ? !canUpdate || editing.revisionState === 'in_review' : !canCreate)) {
        throw new Error('Hiện vật chưa sẵn sàng để lưu.');
      }
      const payload = buildExhibitPayload(values);
      if (id) {
        const expectedVersion = autosaveRef.current?.version ?? editing?.version;
        if (expectedVersion === undefined) throw new Error('Chưa biết version hiện vật đang sửa.');
        return exhibitsService.update(id, { ...payload, expectedVersion });
      }
      return exhibitsService.create(payload);
    },
    onSuccess: async (saved, { id, session }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['admin-exhibits'] }),
        queryClient.cancelQueries({ queryKey: ['admin-exhibit-detail', saved.id], exact: true }),
      ]);
      seedSavedRow(saved);
      await queryClient.invalidateQueries({ queryKey: ['admin-exhibit-detail', saved.id], exact: true, refetchType: 'none' });
      void queryClient.invalidateQueries({ queryKey: ['admin-exhibits'] });
      notify.success(
        id
          ? `Đã lưu bản nháp hiện vật "${getDisplayText(saved.content.name, 'vi')}"`
          : `Đã tạo bản nháp hiện vật mới "${getDisplayText(saved.content.name, 'vi')}"`,
      );
      if (editSessionRef.current === session) {
        editSessionRef.current++;
        stopAutosave();
        drawer.close();
      }
    },
    onError: (err, { session }) => {
      if (editSessionRef.current === session) autosaveRef.current?.resume();
      if (err instanceof ApiException) {
        if (err.status === 409) {
          notify.error(err.message);
          return;
        }
        if (editSessionRef.current === session) showFieldErrors(err);
      }
      notify.error(err instanceof Error ? err.message : 'Lưu hiện vật thất bại');
    },
  });

  /** Thay row vừa lưu vào mọi trang danh sách đã cache có chứa nó (không chèn row mới). */
  function seedSavedRow(saved: ExhibitRow) {
    queryClient.setQueriesData<Page<ExhibitRow>>({ queryKey: ['admin-exhibits'] }, (cached) => {
      // Các query QR dùng cùng tiền tố nhưng trả về mảng, không phải Page.
      if (!cached || !Array.isArray(cached.items) || !cached.items.some(item => item.id === saved.id)) return cached;
      return { ...cached, items: cached.items.map(item => item.id === saved.id ? saved : item) };
    });
  }

  function stopAutosave() {
    autosaveRef.current?.dispose();
    autosaveRef.current = null;
    setAutosave({ status: 'idle', savedAt: null });
  }

  /** Bật autosave cho detail vừa hydrate: version và snapshot gốc lấy từ chính detail đó. */
  function startAutosave(detail: ExhibitDetail, values: ExhibitFormValues, session: number) {
    stopAutosave();
    if (detail.revisionState === 'in_review' || !canUpdate) return;
    autosaveRef.current = createDraftAutosaver<CreateExhibitInput>({
      initialVersion: detail.version,
      initialSnapshot: buildExhibitPayload(values),
      save: async (payload, expectedVersion) => {
        const saved = await exhibitsService.update(detail.id, { ...payload, expectedVersion } as UpdateExhibitInput);
        if (editSessionRef.current === session) {
          setEditing(prev => (prev?.id === saved.id ? { ...prev, ...saved } : prev));
          seedSavedRow(saved);
          void queryClient.invalidateQueries({ queryKey: ['admin-exhibit-detail', saved.id], exact: true, refetchType: 'none' });
        }
        return saved;
      },
      isConflict: error => error instanceof ApiException && error.status === 409,
      // Chỉ thử lại lỗi tạm thời; 403/404/422… lặp lại cũng không thành công.
      isRetryable: error => !(error instanceof ApiException) || error.status === 0 || error.status === 429 || error.status >= 500,
      onStatus: status => {
        if (editSessionRef.current !== session) return;
        setAutosave(prev => ({ status, savedAt: status === 'saved' ? new Date() : prev.savedAt }));
      },
    });
  }

  // Mỗi thay đổi hợp lệ của form đang sửa → xếp lịch lưu nháp (debounce nằm trong autosaver).
  useEffect(() => {
    if (!opened || editLoadState !== 'ready' || !autosaveRef.current) return;
    if (form.isValid()) autosaveRef.current.schedule(buildExhibitPayload(form.values));
    // form object ổn định; chỉ chạy lại khi giá trị form / phiên thay đổi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.values, opened, editLoadState]);

  /** Gắn lỗi theo field của API vào form, chuyển tới tab có lỗi; lỗi không gắn được thì báo chung. */
  function showFieldErrors(err: ApiException) {
    const { fieldErrors, general, firstTab } = mapExhibitErrors(err.errors);
    form.setErrors(fieldErrors);
    if (firstTab) setFormTab(firstTab);
    for (const message of general) notify.error(message, 'Cần sửa');
  }

  const submitReviewMutation = useMutation({
    mutationFn: ({ exhibit }: { exhibit: ExhibitRow; session: number }) => exhibitsService.submitReview(exhibit.id),
    onSuccess: () => {
      notify.success('Đã gửi hiện vật vào hàng chờ kiểm duyệt (IN_REVIEW)');
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['moderation', 'queue'] });
    },
    onError: (err, { exhibit, session: submittedSession }) => {
      // 422 từ cổng Submit Review (§5.2, FR-97): mở form và chỉ ra đúng ô cần sửa.
      if (err instanceof ApiException && err.status === 422 && err.errors.length > 0 && canUpdate && editSessionRef.current === submittedSession) {
        const loading = openEdit(exhibit);
        const session = editSessionRef.current;
        void loading.then((loaded) => {
          if (loaded && editSessionRef.current === session) showFieldErrors(err);
        });
        notify.error(
          `Chưa đủ điều kiện gửi duyệt (${err.errors.length} lỗi). Các ô cần sửa đã được đánh dấu.`,
          'Không gửi được',
        );
        return;
      }
      notify.error(
        err instanceof Error ? err.message : 'Gửi kiểm duyệt hiện vật thất bại',
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => exhibitsService.delete(id),
    onSuccess: async () => {
      notify.success('Đã xóa bản nháp hiện vật');
      if (page > 1 && exhibitsQuery.data?.items.length === 1) setPage(page - 1);
      await refreshLifecycleQueries();
      titleRef.current?.focus();
    },
    onError: (err) => {
      notify.error(err instanceof Error ? err.message : 'Xóa hiện vật thất bại');
      void refreshLifecycleQueries();
    },
    onSettled: () => { actionBusyRef.current = false; setIsActionBusy(false); },
  });

  const refreshLifecycleQueries = () => Promise.all([
    ['admin-exhibits'], ['admin-exhibit-detail'], ['rooms'], ['rooms-all-select'],
    ['moderation'], ['museum-tour'], ['museum-footer'], ['public-room'],
  ].map(queryKey => queryClient.invalidateQueries({ queryKey })));

  const selection = useRowSelection(`${page}|${search}|${statusFilter}|${roomFilter}|${trash}`);
  const nameOf = (id: string) => {
    const row = exhibitsQuery.data?.items.find((item) => item.id === id);
    return row ? getDisplayText(row.content.name, 'vi') || 'Chưa đặt tên' : undefined;
  };
  const bulk = useBulkDelete({
    removeMany: exhibitsService.removeMany, noun: 'hiện vật', nameOf,
    onSuccess: selection.clear, onSettled: refreshLifecycleQueries,
  });
  const restore = useBulkRestore({
    restoreMany: exhibitsService.restoreMany, noun: 'hiện vật', nameOf,
    onSuccess: selection.clear, onSettled: refreshLifecycleQueries,
  });
  const bulkAction = trash ? restore : bulk;
  /** Thùng rác: mọi dòng chọn được để khôi phục (back-end chặn nếu phòng đã xóa). */
  const selectBlock = (r: ExhibitRow) => (trash ? null : deletionBlock(r));
  const toggleSelected = (id: string) => selection.setSelectedIds(
    selection.selectedIds.includes(id)
      ? selection.selectedIds.filter((item) => item !== id)
      : [...selection.selectedIds, id],
  );

  const hideMutation = useMutation({
    mutationFn: async (id: string) => {
      const detail = await exhibitsService.get(id);
      if (!canHide || detail.visibility !== 'visible' || !detail.publishedRevisionId) {
        throw new Error('Hiện vật không còn công khai hoặc bạn không có quyền ẩn. Vui lòng tải lại.');
      }
      return moderationService.hide(id, detail.version);
    },
    onSuccess: async () => {
      notify.success('Đã ẩn hiện vật khỏi bảo tàng. Lịch sử và media vẫn được giữ.');
      await refreshLifecycleQueries();
      titleRef.current?.focus();
    },
    onError: (error) => {
      notify.error(error instanceof Error ? error.message : 'Không ẩn được hiện vật');
      void refreshLifecycleQueries();
    },
    onSettled: () => { actionBusyRef.current = false; setIsActionBusy(false); },
  });

  const unhideMutation = useMutation({
    mutationFn: async (id: string) => {
      const detail = await exhibitsService.get(id);
      if (!canHide || detail.visibility !== 'hidden' || !detail.publishedRevisionId) {
        throw new Error('Hiện vật không còn ở trạng thái ẩn hoặc bạn không có quyền. Vui lòng tải lại.');
      }
      return moderationService.unhide(id, detail.version);
    },
    onSuccess: async () => {
      notify.success('Đã bỏ ẩn hiện vật. Bản đã xuất bản hiện đang hiển thị trong bảo tàng.');
      await refreshLifecycleQueries();
      titleRef.current?.focus();
    },
    onError: (error) => {
      notify.error(error instanceof Error ? error.message : 'Không bỏ ẩn được hiện vật');
      void refreshLifecycleQueries();
    },
    onSettled: () => { actionBusyRef.current = false; setIsActionBusy(false); },
  });

  const handleHide = (exhibit: ExhibitRow) => {
    if (!canHide || actionBusyRef.current) return;
    const request = ++actionRequestRef.current;
    confirmAction({
      message: 'Ẩn hiện vật khỏi trang công khai? Lịch sử, bản nháp và media vẫn được giữ.',
      confirmLabel: 'Ẩn khỏi bảo tàng',
      onConfirm: () => {
        if (request !== actionRequestRef.current || actionBusyRef.current) return;
        actionBusyRef.current = true; setIsActionBusy(true);
        hideMutation.mutate(exhibit.id);
      },
    });
  };

  const handleUnhide = (exhibit: ExhibitRow) => {
    if (!canHide || actionBusyRef.current) return;
    const request = ++actionRequestRef.current;
    confirmAction({
      message: 'Hiện lại bản đã xuất bản của hiện vật trên bảo tàng? Bản nháp và phiên bản đang chờ duyệt không bị thay đổi.',
      confirmLabel: 'Bỏ ẩn hiện vật',
      onConfirm: () => {
        if (request !== actionRequestRef.current || actionBusyRef.current) return;
        actionBusyRef.current = true; setIsActionBusy(true);
        unhideMutation.mutate(exhibit.id);
      },
    });
  };

  const openCreate = () => {
    if (saveMutation.isPending) return;
    actionRequestRef.current++;
    if (!deleteMutation.isPending && !hideMutation.isPending && !unhideMutation.isPending) { actionBusyRef.current = false; setIsActionBusy(false); }
    editSessionRef.current++;
    stopAutosave();
    setEditing(null);
    setEditLoadState('ready');
    setFormTab('basic');
    form.reset();
    if (formRoomOptions.length > 0) {
      form.setFieldValue('roomId', formRoomOptions[0].value);
    }
    drawer.open();
  };

  const closeForm = () => {
    if (saveMutation.isPending) return;
    editSessionRef.current++;
    stopAutosave();
    drawer.close();
  };

  const openEdit = (exhibit: ExhibitRow): Promise<boolean> => {
    if (saveMutation.isPending) return Promise.resolve(false);
    actionRequestRef.current++;
    if (!deleteMutation.isPending && !hideMutation.isPending && !unhideMutation.isPending) { actionBusyRef.current = false; setIsActionBusy(false); }
    const session = ++editSessionRef.current;
    stopAutosave();
    setEditing(exhibit);
    setEditLoadState('loading');
    form.clearErrors();
    setFormTab('basic');
    drawer.open();
    return loadEditDetail(exhibit.id, session);
  };

  const loadEditDetail = async (id: string, session: number): Promise<boolean> => {
    const queryKey = ['admin-exhibit-detail', id];
    try {
      await queryClient.cancelQueries({ queryKey, exact: true });
      if (editSessionRef.current !== session) return false;
      const detail = await queryClient.fetchQuery({
        queryKey, queryFn: () => exhibitsService.get(id), staleTime: 0, retry: false,
      });
      if (editSessionRef.current !== session) return false;
      const values = hydrateEditForm(detail);
      setEditing(detail);
      setEditLoadState('ready');
      startAutosave(detail, values, session);
      return true;
    } catch {
      if (editSessionRef.current === session) setEditLoadState('error');
      return false;
    }
  };

  function hydrateEditForm(detail: ExhibitDetail): ExhibitFormValues {
    const values = toExhibitFormValues(detail);
    form.setValues(values);
    form.clearErrors();
    return values;
  }

  const openDetail = (exhibit: ExhibitRow) => {
    actionRequestRef.current++;
    if (!deleteMutation.isPending && !hideMutation.isPending && !unhideMutation.isPending) { actionBusyRef.current = false; setIsActionBusy(false); }
    setDetailId(exhibit.id);
    detailDrawer.open();
  };

  const handleSubmitReview = (exhibit: ExhibitRow) => {
    confirmAction({
      message: `Bạn có chắc chắn muốn gửi hiện vật "${getDisplayText(exhibit.content.name, 'vi')}" đi kiểm duyệt?`,
      confirmLabel: 'Gửi kiểm duyệt',
      onConfirm: () => submitReviewMutation.mutate({ exhibit, session: editSessionRef.current }),
    });
  };

  const handleDelete = async (exhibit: ExhibitRow) => {
    if (!canDelete || actionBusyRef.current) return;
    const request = ++actionRequestRef.current;
    actionBusyRef.current = true; setIsActionBusy(true);
    try {
      const detail = await exhibitsService.get(exhibit.id);
      if (request !== actionRequestRef.current) return;
      const reason = deletionBlock(detail, detail.revisions);
      if (reason) { notify.error(reason); void refreshLifecycleQueries(); return; }
      confirmAction({
        message: `Xóa hiện vật "${getDisplayText(detail.content.name, 'vi')}"? Hiện vật được xóa mềm (ẩn khỏi hệ thống), lịch sử phiên bản và media vẫn được giữ.`,
        danger: true,
        confirmLabel: 'Xóa bản nháp',
        onConfirm: () => {
          if (request !== actionRequestRef.current || actionBusyRef.current) return;
          actionBusyRef.current = true; setIsActionBusy(true);
          deleteMutation.mutate(detail.id);
        },
      });
    } catch (error) {
      if (request === actionRequestRef.current) notify.error(error instanceof Error ? error.message : 'Không tải được hiện vật');
    } finally {
      if (request === actionRequestRef.current) { actionBusyRef.current = false; setIsActionBusy(false); }
    }
  };

  const columns: Column<ExhibitRow>[] = [
    {
      key: 'name',
      header: 'Hiện vật',
      render: (r) => {
        const nameVi = getDisplayText(r.content.name, 'vi');
        const nameEn = getDisplayText(r.content.name, 'en');
        return (
          <Group gap="sm" wrap="nowrap">
            <Box
              style={{
                width: 14,
                height: 14,
                borderRadius: r.content.placeholderShape === 'sphere' ? '50%' : 2,
                backgroundColor: r.content.placeholderColor || '#8b7355',
                flexShrink: 0,
              }}
            />
            <Stack gap={2}>
              <Text fw={600} size="sm">
                {nameVi || 'Chưa đặt tên'}
              </Text>
              {nameEn && (
                <Text size="xs" c="dimmed">
                  {nameEn}
                </Text>
              )}
            </Stack>
          </Group>
        );
      },
    },
    {
      key: 'roomId',
      header: 'Phòng trưng bày',
      render: (r) => (
        <Badge variant="light" color="blue" size="sm">
          {roomLabel(r.roomId)}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Xuất bản',
      render: (r) => {
        const badge = getExhibitPublishBadge(r);
        return (
          <Badge color={badge.color} variant={badge.variant} size="sm">
            {badge.label}
          </Badge>
        );
      },
    },
    {
      key: 'revisionState',
      header: 'Kiểm duyệt',
      render: (r) => (
        <Badge
          color={REVISION_STATE_COLOR[r.revisionState] ?? 'gray'}
          variant="light"
          size="sm"
        >
          {REVISION_STATE_LABEL[r.revisionState] ?? r.revisionState}
        </Badge>
      ),
    },
    {
      key: 'version',
      header: 'Phiên bản',
      render: (r) => (
        <Group gap={4}>
          <Badge size="xs" variant="outline" color="dark">
            Bản #{r.currentRevisionNo}
          </Badge>
          <Code fz="xs">v{r.version}</Code>
        </Group>
      ),
    },
    {
      key: 'hotspotsCount',
      header: 'Hotspots',
      render: (r) => (
        <Badge variant="subtle" color="indigo" size="sm">
          {r.hotspotsCount} điểm
        </Badge>
      ),
    },
    {
      key: 'displayOrder',
      header: 'Thứ tự',
      render: (r) => (
        <Text size="xs" fw={500} c="dimmed">
          #{r.displayOrder}
        </Text>
      ),
    },
    ...(trash ? [{
      key: 'deletedAt',
      header: 'Ngày xóa',
      render: (r: ExhibitRow) => <Text size="xs" c="dimmed">{formatDeletedAt(r.deletedAt)}</Text>,
    }] : []),
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        if (trash) {
          return (
            <Group gap={6} justify="flex-end" wrap="nowrap">
              <RestoreRowButton label={`Khôi phục hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                disabled={restore.isPending} onClick={() => restore.confirmRestore([r.id])} />
            </Group>
          );
        }
        const isPublished = r.status === 'published';
        const isInReview = r.revisionState === 'in_review';
        const deleteReason = deletionBlock(r);

        return (
          <Group gap={6} justify="flex-end" wrap="nowrap">
            <Tooltip label="Xem chi tiết & lịch sử phiên bản">
              <ActionIcon variant="subtle" color="blue" onClick={() => openDetail(r)}>
                <IconEye size={18} />
              </ActionIcon>
            </Tooltip>

            {canUpdate && (
              <Tooltip
                label={
                  isInReview
                    ? 'Chặn sửa: Hiện vật đang trong hàng chờ kiểm duyệt (BR-26)'
                    : isPublished
                      ? 'Chỉnh sửa (sẽ tự động phân nhánh revision mới theo BR-21)'
                      : 'Chỉnh sửa bản nháp hiện vật'
                }
              >
                <ActionIcon
                  variant="subtle"
                  disabled={isInReview}
                  color={isInReview ? 'gray' : 'aura'}
                  onClick={() => openEdit(r)}
                >
                  <IconEdit size={18} />
                </ActionIcon>
              </Tooltip>
            )}

            {canSubmit && (r.revisionState === 'draft' || r.revisionState === 'rejected') && (
              <Tooltip label="Gửi bản nháp này đi kiểm duyệt">
                <ActionIcon
                  variant="subtle"
                  color="yellow"
                  aria-label={`Gửi kiểm duyệt hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                  onClick={() => handleSubmitReview(r)}
                >
                  <IconSend size={18} />
                </ActionIcon>
              </Tooltip>
            )}

            {canDelete && (
              <Tooltip
                label={deleteReason ?? 'Xóa bản nháp hiện vật'}
              >
                <ActionIcon
                  variant="subtle"
                  aria-label={`Xóa hiện vật ${getDisplayText(r.content.name)}`}
                  color={deleteReason ? 'gray' : 'red'}
                  disabled={!!deleteReason || isActionBusy}
                  onClick={() => handleDelete(r)}
                >
                  <IconTrash size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            {canHide && r.visibility === 'visible' && r.publishedRevisionId && (
              <Tooltip label="Ẩn khỏi bảo tàng, giữ lịch sử và media">
                <ActionIcon variant="subtle" color="gray" disabled={isActionBusy}
                  aria-label={`Ẩn hiện vật ${getDisplayText(r.content.name)}`} onClick={() => handleHide(r)}>
                  <IconEyeOff size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            {canHide && r.visibility === 'hidden' && r.publishedRevisionId && (
              <Tooltip label="Bỏ ẩn bản đã xuất bản, giữ bản nháp và lịch sử">
                <ActionIcon variant="subtle" color="teal" disabled={isActionBusy}
                  aria-label={`Bỏ ẩn hiện vật ${getDisplayText(r.content.name)}`} onClick={() => handleUnhide(r)}>
                  <IconEye size={18} />
                </ActionIcon>
              </Tooltip>
            )}
            <Tooltip label="Mã QR dán cạnh hiện vật">
              <ActionIcon variant="subtle" color="dark" aria-label={`Mã QR hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                onClick={() => openQr(r)}>
                <IconQrcode size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        titleRef={titleRef}
        title="Hiện vật"
        description="Quản lý hiện vật 3D, tọa độ không gian, phiên bản nội dung song ngữ và điểm tương tác"
        actions={
          <Group gap="xs">
            {canUpdate && (
              <Button variant="default" leftSection={<IconListNumbers size={16} />} onClick={tourOrder.open}>
                Thứ tự tour
              </Button>
            )}
            {!trash && (
              <Menu position="bottom-end" withinPortal>
                <Menu.Target>
                  <Button variant="default" leftSection={<IconDownload size={16} />} loading={exportMutation.isPending}>
                    Xuất
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Label>Theo bộ lọc đang xem</Menu.Label>
                  <Menu.Item onClick={() => exportMutation.mutate('csv')}>CSV (mở bằng Excel)</Menu.Item>
                  <Menu.Item onClick={() => exportMutation.mutate('json')}>JSON</Menu.Item>
                </Menu.Dropdown>
              </Menu>
            )}
            {canCreate && !trash && (
              <Button variant="default" leftSection={<IconFileImport size={16} />} onClick={importModal.open}>
                Nhập
              </Button>
            )}
            {canCreate && !trash && (
              <Button leftSection={<IconPlus size={16} />} onClick={openCreate}>
                Thêm hiện vật
              </Button>
            )}
          </Group>
        }
      />

      <ExhibitQrModal target={qrTarget} onClose={() => setQrTarget(null)} />

      <ExhibitImportModal opened={importOpened} onClose={importModal.close} />

      <TourOrderModal
        opened={tourOrderOpened}
        onClose={tourOrder.close}
        rooms={formRoomOptions}
        initialRoomId={queryRoomId}
      />

      <Card withBorder p="md" mb="md" radius="sm">
        <Grid gutter="md" align="flex-end">
          <Grid.Col span={{ base: 12, sm: 5 }}>
            <TextInput
              leftSection={<IconSearch size={16} />}
              placeholder="Tìm kiếm hiện vật theo tên tiếng Việt / Anh..."
              value={search}
              onChange={(e) => {
                setSearch(e.currentTarget.value);
                setPage(1);
              }}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 4 }}>
            <Select
              data={roomOptions}
              value={roomFilter}
              onChange={(val) => {
                setRoomFilter(val || 'all');
                setPage(1);
              }}
            />
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 3 }}>
            <Select
              data={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val || 'all');
                setPage(1);
              }}
            />
          </Grid.Col>
        </Grid>
      </Card>

      <Group justify={canDelete ? 'space-between' : 'flex-end'} mb="sm">
        {canDelete && <TrashToggle trash={trash} onChange={(value) => { setTrash(value); setPage(1); }} />}
        <SegmentedControl size="xs" value={view} onChange={(v) => setView(v as 'table' | 'card')}
          data={[
            { value: 'table', label: <Center style={{ gap: 6 }}><IconTable size={14} /> Bảng</Center> },
            { value: 'card', label: <Center style={{ gap: 6 }}><IconLayoutGrid size={14} /> Thẻ</Center> },
          ]} />
      </Group>

      {canDelete && (
        <>
          <BulkActionBar count={selection.selectedIds.length} onClear={selection.clear}
            action={trash ? 'restore' : 'delete'} loading={bulkAction.isPending}
            onDelete={() => (trash ? restore.confirmRestore : bulk.confirmDelete)(selection.selectedIds)} />
          <BulkDeleteFailures failures={bulkAction.failures} onClose={bulkAction.dismissFailures}
            action={trash ? 'restore' : 'delete'} />
        </>
      )}

      {view === 'table' ? (
        <Card withBorder p={0} radius="sm">
          <DataTable
            columns={columns}
            data={exhibitsQuery.data?.items ?? []}
            rowKey={(r) => r.id}
            selection={canDelete ? {
              selectedIds: selection.selectedIds,
              onChange: selection.setSelectedIds,
              disabledReason: selectBlock,
              rowLabel: (r) => getDisplayText(r.content.name) || 'Chưa đặt tên',
            } : undefined}
            total={exhibitsQuery.data?.total ?? 0}
            page={page}
            pageSize={EXHIBITS_PAGE_SIZE}
            onPageChange={setPage}
            loading={exhibitsQuery.isLoading}
            emptyText={trash ? 'Không có hiện vật đã xóa phù hợp với bộ lọc.' : 'Không tìm thấy hiện vật nào phù hợp với bộ lọc.'}
          />
        </Card>
      ) : (
        <>
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
            {(exhibitsQuery.data?.items ?? []).map((r) => {
              const deleteReason = selectBlock(r);
              const isInReview = r.revisionState === 'in_review';
              return (
                <Card key={r.id} withBorder radius="md" p="md">
                  <Group justify="space-between" wrap="nowrap" mb={6}>
                    <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                      {canDelete && (
                        <Checkbox aria-label={`Chọn ${getDisplayText(r.content.name) || 'hiện vật'}`}
                          checked={selection.selectedIds.includes(r.id)} disabled={!!deleteReason}
                          title={deleteReason ?? undefined} onChange={() => toggleSelected(r.id)} />
                      )}
                      <Box style={{ width: 16, height: 16, flexShrink: 0,
                        borderRadius: r.content.placeholderShape === 'sphere' ? '50%' : 3,
                        backgroundColor: r.content.placeholderColor || '#8b7355' }} />
                      <Text fw={700} size="sm" lineClamp={1}>{getDisplayText(r.content.name) || 'Chưa đặt tên'}</Text>
                    </Group>
                    <Badge color={REVISION_STATE_COLOR[r.revisionState] ?? 'gray'} variant="light" size="sm">
                      {REVISION_STATE_LABEL[r.revisionState] ?? r.revisionState}
                    </Badge>
                  </Group>
                  <Group gap={6} mb="xs">
                    <Badge variant="light" color="blue" size="xs">{roomLabel(r.roomId)}</Badge>
                    {(() => {
                      const badge = getExhibitPublishBadge(r, true);
                      return (
                        <Badge color={badge.color} variant={badge.variant} size="xs">
                          {badge.label}
                        </Badge>
                      );
                    })()}
                    <Badge variant="subtle" color="indigo" size="xs">{r.hotspotsCount} hotspot</Badge>
                    <Badge size="xs" variant="outline" color="dark">#{r.displayOrder}</Badge>
                  </Group>
                  {trash ? (
                  <Group gap={4} justify="space-between">
                    <Text size="xs" c="dimmed">Xóa lúc {formatDeletedAt(r.deletedAt)}</Text>
                    <RestoreRowButton label={`Khôi phục hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`}
                      disabled={restore.isPending} onClick={() => restore.confirmRestore([r.id])} />
                  </Group>
                  ) : (
                  <Group gap={4} justify="flex-end">
                    <Tooltip label="Xem chi tiết"><ActionIcon variant="subtle" color="blue" onClick={() => openDetail(r)}><IconEye size={18} /></ActionIcon></Tooltip>
                    {canUpdate && (
                      <Tooltip label={isInReview ? 'Đang chờ kiểm duyệt (BR-26)' : 'Chỉnh sửa'}>
                        <ActionIcon variant="subtle" disabled={isInReview} color={isInReview ? 'gray' : 'aura'} onClick={() => openEdit(r)}><IconEdit size={18} /></ActionIcon>
                      </Tooltip>
                    )}
                    {canSubmit && (r.revisionState === 'draft' || r.revisionState === 'rejected') && (
                      <Tooltip label="Gửi kiểm duyệt"><ActionIcon variant="subtle" color="yellow" aria-label={`Gửi kiểm duyệt hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`} onClick={() => handleSubmitReview(r)}><IconSend size={18} /></ActionIcon></Tooltip>
                    )}
                    {canHide && r.visibility === 'visible' && r.publishedRevisionId && (
                      <Tooltip label="Ẩn khỏi bảo tàng"><ActionIcon variant="subtle" color="gray" disabled={isActionBusy} onClick={() => handleHide(r)}><IconEyeOff size={18} /></ActionIcon></Tooltip>
                    )}
                    {canHide && r.visibility === 'hidden' && r.publishedRevisionId && (
                      <Tooltip label="Bỏ ẩn"><ActionIcon variant="subtle" color="teal" disabled={isActionBusy} onClick={() => handleUnhide(r)}><IconEye size={18} /></ActionIcon></Tooltip>
                    )}
                    {canDelete && (
                      <Tooltip label={deleteReason ?? 'Xóa bản nháp'}>
                        <ActionIcon variant="subtle" color={deleteReason ? 'gray' : 'red'} disabled={!!deleteReason || isActionBusy} onClick={() => handleDelete(r)}><IconTrash size={18} /></ActionIcon>
                      </Tooltip>
                    )}
                    <Tooltip label="Mã QR"><ActionIcon variant="subtle" color="dark" aria-label={`Mã QR hiện vật ${getDisplayText(r.content.name) || 'chưa đặt tên'}`} onClick={() => openQr(r)}><IconQrcode size={18} /></ActionIcon></Tooltip>
                  </Group>
                  )}
                </Card>
              );
            })}
          </SimpleGrid>
          {!exhibitsQuery.isLoading && (exhibitsQuery.data?.items.length ?? 0) === 0 && (
            <Text c="dimmed" ta="center" py="xl">
              {trash ? 'Không có hiện vật đã xóa phù hợp với bộ lọc.' : 'Không tìm thấy hiện vật nào phù hợp với bộ lọc.'}
            </Text>
          )}
          {exhibitsQuery.data && exhibitsQuery.data.total > EXHIBITS_PAGE_SIZE && (
            <Group justify="center" mt="md">
              <Pagination value={page} total={Math.ceil(exhibitsQuery.data.total / EXHIBITS_PAGE_SIZE)} onChange={setPage} />
            </Group>
          )}
        </>
      )}

      <ExhibitFormDrawer
        opened={opened}
        onClose={closeForm}
        editing={editing}
        editLoadState={editLoadState}
        canCreate={canCreate}
        canUpdate={canUpdate}
        autosave={autosave}
        form={form}
        formTab={formTab}
        onFormTabChange={setFormTab}
        roomOptions={formRoomOptions}
        isSaving={saveMutation.isPending}
        onRetryLoad={(exhibit) => void openEdit(exhibit)}
        onSubmit={(values) => {
          if (saveMutation.isPending) return;
          // Lưu tay đã gửi đủ giá trị form: hủy autosave đang chờ để hai request cùng version không đua.
          autosaveRef.current?.pause();
          saveMutation.mutate({ values, id: editing?.id ?? null, session: editSessionRef.current });
        }}
      />

      <ExhibitDetailDrawer
        opened={detailOpened}
        onClose={detailDrawer.close}
        loading={detailQuery.isLoading}
        detail={detailQuery.data}
      />
    </>
  );
}
