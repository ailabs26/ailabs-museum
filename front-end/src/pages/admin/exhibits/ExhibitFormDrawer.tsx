import {
  Alert,
  Button,
  Card,
  Divider,
  Drawer,
  Flex,
  Grid,
  Group,
  NumberInput,
  Select,
  Stack,
  Tabs,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import { IconBox, IconInfoCircle, IconLanguage, IconMapPin, IconPhoto } from '@tabler/icons-react';
import { ExhibitTranslationsPanel } from '@/components/cms/ExhibitTranslationsPanel';
import { GallerySlotPicker } from '@/components/cms/GallerySlotPicker';
import type { AutosaveStatus } from '@/helpers/draftAutosave';
import { firstTabWithError, type ExhibitFormTab } from '@/helpers/exhibitFormErrors';
import type { ExhibitRow } from '@/services/exhibits.service';
import { MediaSlotSelect } from '@/shared/components/media/MediaSlotSelect';
import {
  SHAPE_OPTIONS,
  type EditLoadState,
  type ExhibitFormValues,
  type MediaSlotField,
} from './exhibitHelpers';
import { ExhibitHotspotsFormSection } from './ExhibitHotspotsSection';

export interface AutosaveState {
  status: AutosaveStatus;
  savedAt: Date | null;
}

export type ExhibitFormGuardState = 'loading' | 'error' | 'in_review' | 'forbidden' | 'ready';

/** Xác định trạng thái chặn/hiển thị của drawer biểu mẫu (tải, lỗi, BR-26 in_review, thiếu quyền, sẵn sàng). */
export function getExhibitFormGuard({
  editLoadState,
  editing,
  canCreate,
  canUpdate,
}: {
  editLoadState: EditLoadState;
  editing: Pick<ExhibitRow, 'revisionState'> | null;
  canCreate: boolean;
  canUpdate: boolean;
}): ExhibitFormGuardState {
  if (editLoadState === 'loading') return 'loading';
  if (editLoadState === 'error') return 'error';
  if (editing?.revisionState === 'in_review') return 'in_review';
  if (editing ? !canUpdate : !canCreate) return 'forbidden';
  return 'ready';
}

export function getExhibitFormTitle(editing: Pick<ExhibitRow, 'id'> | null): string {
  return editing ? `Chỉnh sửa hiện vật #${editing.id.slice(0, 8)}` : 'Thêm hiện vật mới';
}

export function getAutosaveStatusText(autosave: AutosaveState): string | null {
  if (autosave.status === 'saving') return 'Đang tự động lưu…';
  if (autosave.status === 'error') return 'Tự động lưu thất bại — sẽ thử lại.';
  if (autosave.status === 'saved') {
    return `Đã lưu nháp lúc ${autosave.savedAt?.toLocaleTimeString('vi-VN') ?? ''}`;
  }
  return null;
}

export interface ExhibitFormDrawerProps {
  opened: boolean;
  onClose: () => void;
  editing: ExhibitRow | null;
  editLoadState: EditLoadState;
  canCreate: boolean;
  canUpdate: boolean;
  autosave: AutosaveState;
  form: UseFormReturnType<ExhibitFormValues>;
  formTab: ExhibitFormTab;
  onFormTabChange: (tab: ExhibitFormTab) => void;
  roomOptions: { value: string; label: string }[];
  isSaving: boolean;
  onRetryLoad: (exhibit: ExhibitRow) => void;
  onSubmit: (values: ExhibitFormValues) => void;
}

/** Drawer tạo mới / chỉnh sửa hiện vật gồm 5 tab, cảnh báo BR-21 và trạng thái autosave (VT-079). */
export function ExhibitFormDrawer({
  opened,
  onClose,
  editing,
  editLoadState,
  canCreate,
  canUpdate,
  autosave,
  form,
  formTab,
  onFormTabChange,
  roomOptions,
  isSaving,
  onRetryLoad,
  onSubmit,
}: ExhibitFormDrawerProps) {
  const guard = getExhibitFormGuard({ editLoadState, editing, canCreate, canUpdate });
  const autosaveText = editing ? getAutosaveStatusText(autosave) : null;

  /** Props cho ô chọn media của một slot (Select của Mantine không dùng getInputProps cho null). */
  const slotProps = (field: MediaSlotField) => ({
    value: form.values[field],
    onChange: (value: string | null) => form.setFieldValue(field, value),
    error: form.errors[field] as string | undefined,
  });

  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      closeOnEscape={!isSaving}
      closeOnClickOutside={!isSaving}
      title={
        <Group gap="xs">
          <IconBox size={20} />
          <Text fw={700}>{getExhibitFormTitle(editing)}</Text>
        </Group>
      }
      position="right"
      size="xl"
    >
      {guard === 'loading' ? (
        <Text role="status">Đang tải hiện vật…</Text>
      ) : guard === 'error' ? (
        <Alert color="red" role="alert" title="Không tải được hiện vật">
          <Text>Không thể tải bản nháp mới nhất. Vui lòng thử lại trước khi chỉnh sửa.</Text>
          <Button mt="sm" onClick={() => editing && onRetryLoad(editing)}>
            Thử lại
          </Button>
        </Alert>
      ) : guard === 'in_review' || guard === 'forbidden' ? (
        <Alert role="alert">
          {guard === 'in_review'
            ? 'Hiện vật đang chờ duyệt, không thể chỉnh sửa.'
            : 'Bạn không có quyền chỉnh sửa hiện vật này.'}
        </Alert>
      ) : (
        <>
          {editing && autosave.status === 'conflict' && (
            <Alert color="orange" role="alert" title="Có bản mới hơn trên máy chủ" mb="md">
              <Text size="sm">
                Tự động lưu đã dừng để không ghi đè dữ liệu mới hơn. Nội dung bạn đang nhập vẫn còn trong form — hãy sao
                chép phần cần giữ rồi tải bản mới nhất.
              </Text>
              <Button mt="sm" size="xs" variant="light" onClick={() => onRetryLoad(editing)}>
                Tải bản mới nhất
              </Button>
            </Alert>
          )}
          {autosaveText && (
            <Text size="xs" c={autosave.status === 'error' ? 'red' : 'dimmed'} aria-live="polite" mb="xs">
              {autosaveText}
            </Text>
          )}
          {/* noValidate: `required` gốc của trình duyệt chặn submit âm thầm khi ô lỗi nằm ở tab đang ẩn. */}
          <form
            noValidate
            onSubmit={form.onSubmit(
              onSubmit,
              // Lỗi validate nằm ở tab khác thì chuyển tới đó — không để nút "Lưu" im lặng.
              (errors) => {
                const tab = firstTabWithError(Object.keys(errors));
                if (tab) onFormTabChange(tab);
              },
            )}
          >
            <Stack gap="md">
              {editing && editing.status === 'published' && (
                <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light">
                  <Text size="sm">
                    <strong>Quy tắc SRS BR-21:</strong> Hiện vật này đang ở trạng thái xuất bản chính thức. Lưu thay đổi
                    sẽ tự động <strong>phân nhánh (fork) một bản revision nháp mới</strong> (Bản #
                    {editing.currentRevisionNo + 1}), đảm bảo khách tham quan không bị gián đoạn.
                  </Text>
                </Alert>
              )}

              <Tabs value={formTab} onChange={(value) => value && onFormTabChange(value as ExhibitFormTab)}>
                <Tabs.List mb="md">
                  <Tabs.Tab value="basic">Thông tin cơ bản</Tabs.Tab>
                  <Tabs.Tab value="transform">Vị trí 3D & Khối tạm</Tabs.Tab>
                  <Tabs.Tab value="media" leftSection={<IconPhoto size={14} />}>
                    Media & thuyết minh
                  </Tabs.Tab>
                  <Tabs.Tab value="hotspots" leftSection={<IconMapPin size={14} />}>
                    Hotspots ({form.values.hotspots.length})
                  </Tabs.Tab>
                  <Tabs.Tab value="translations" leftSection={<IconLanguage size={14} />}>
                    Bản dịch
                  </Tabs.Tab>
                </Tabs.List>

                {/* Tab 1: Thông tin cơ bản */}
                <Tabs.Panel value="basic">
                  <Stack gap="sm">
                    <Select
                      label="Phòng trưng bày"
                      placeholder="Chọn phòng chứa hiện vật"
                      data={roomOptions}
                      required
                      {...form.getInputProps('roomId')}
                    />

                    <Grid gutter="sm">
                      <Grid.Col span={6}>
                        <TextInput
                          label="Tên hiện vật (Tiếng Việt)"
                          data-autofocus
                          placeholder="Ví dụ: Trống đồng Đông Sơn"
                          required
                          {...form.getInputProps('nameVi')}
                        />
                      </Grid.Col>
                      <Grid.Col span={6}>
                        <TextInput
                          label="Tên hiện vật (Tiếng Anh)"
                          placeholder="Ví dụ: Dong Son Bronze Drum"
                          {...form.getInputProps('nameEn')}
                        />
                      </Grid.Col>
                    </Grid>

                    <Textarea
                      label="Mô tả hiện vật (Tiếng Việt)"
                      placeholder="Mô tả chi tiết nguồn gốc, niên đại, chất liệu..."
                      minRows={3}
                      {...form.getInputProps('descriptionVi')}
                    />

                    <Textarea
                      label="Mô tả hiện vật (Tiếng Anh)"
                      placeholder="Detailed description in English..."
                      minRows={3}
                      {...form.getInputProps('descriptionEn')}
                    />

                    <NumberInput
                      label="Thứ tự hiển thị trong phòng"
                      min={0}
                      {...form.getInputProps('displayOrder')}
                    />
                  </Stack>
                </Tabs.Panel>

                {/* Tab 2: Vị trí 3D & Khối tạm */}
                <Tabs.Panel value="transform">
                  <Stack gap="md">
                    <Card withBorder p="sm" radius="xs" bg="gray.0">
                      <Text fw={600} size="sm" mb="xs">
                        1. Vị trí trưng bày (bục trong phòng 3D)
                      </Text>
                      <GallerySlotPicker
                        roomId={form.values.roomId}
                        exhibitId={editing?.id}
                        position={{ x: form.values.positionX, y: form.values.positionY, z: form.values.positionZ }}
                        autoAssign={!editing || editing.roomId !== form.values.roomId}
                        isActive={formTab === 'transform'}
                        onSelect={(position) =>
                          form.setValues({ positionX: position.x, positionY: position.y, positionZ: position.z })
                        }
                      />
                      {/* Phòng legacy/dữ liệu cũ vẫn sửa được tọa độ tự do; không xóa các trường này. */}
                      <details data-advanced-position style={{ marginTop: 12 }}>
                        <summary style={{ cursor: 'pointer', fontSize: 13 }}>
                          Tọa độ nâng cao (legacy — mét, Y hướng lên)
                        </summary>
                        <Text size="xs" c="dimmed" my="xs">
                          Nhập tọa độ tự do sẽ đưa hiện vật ra khỏi bục; phòng có hiện vật như vậy hiển thị theo bố cục cũ.
                        </Text>
                        <Grid gutter="xs">
                          <Grid.Col span={4}>
                            <NumberInput label="X" step={0.1} decimalScale={2} {...form.getInputProps('positionX')} />
                          </Grid.Col>
                          <Grid.Col span={4}>
                            <NumberInput label="Y" step={0.1} decimalScale={2} {...form.getInputProps('positionY')} />
                          </Grid.Col>
                          <Grid.Col span={4}>
                            <NumberInput label="Z" step={0.1} decimalScale={2} {...form.getInputProps('positionZ')} />
                          </Grid.Col>
                        </Grid>
                      </details>
                    </Card>

                    <Card withBorder p="sm" radius="xs" bg="gray.0">
                      <Text fw={600} size="sm" mb="xs">
                        2. Góc xoay 3D (Rotation — radian)
                      </Text>
                      <Grid gutter="xs">
                        <Grid.Col span={4}>
                          <NumberInput label="Rot X" step={0.1} decimalScale={2} {...form.getInputProps('rotationX')} />
                        </Grid.Col>
                        <Grid.Col span={4}>
                          <NumberInput label="Rot Y" step={0.1} decimalScale={2} {...form.getInputProps('rotationY')} />
                        </Grid.Col>
                        <Grid.Col span={4}>
                          <NumberInput label="Rot Z" step={0.1} decimalScale={2} {...form.getInputProps('rotationZ')} />
                        </Grid.Col>
                      </Grid>
                    </Card>

                    <Card withBorder p="sm" radius="xs" bg="gray.0">
                      <Text fw={600} size="sm" mb="xs">
                        3. Tỉ lệ 3D (Scale — từng trục lớn hơn 0)
                      </Text>
                      <Grid gutter="xs">
                        <Grid.Col span={4}>
                          <NumberInput
                            label="Scale X"
                            min={0.01}
                            clampBehavior="none"
                            step={0.1}
                            decimalScale={2}
                            {...form.getInputProps('scaleX')}
                          />
                        </Grid.Col>
                        <Grid.Col span={4}>
                          <NumberInput
                            label="Scale Y"
                            min={0.01}
                            clampBehavior="none"
                            step={0.1}
                            decimalScale={2}
                            {...form.getInputProps('scaleY')}
                          />
                        </Grid.Col>
                        <Grid.Col span={4}>
                          <NumberInput
                            label="Scale Z"
                            min={0.01}
                            clampBehavior="none"
                            step={0.1}
                            decimalScale={2}
                            {...form.getInputProps('scaleZ')}
                          />
                        </Grid.Col>
                      </Grid>
                    </Card>

                    <Grid gutter="sm">
                      <Grid.Col span={6}>
                        <Select
                          label="Hình khối tạm khi chưa có 3D Model"
                          data={SHAPE_OPTIONS}
                          {...form.getInputProps('placeholderShape')}
                        />
                      </Grid.Col>
                      <Grid.Col span={6}>
                        <TextInput
                          label="Màu khối tạm (Mã Hex)"
                          placeholder="#8b7355"
                          {...form.getInputProps('placeholderColor')}
                        />
                      </Grid.Col>
                    </Grid>
                  </Stack>
                </Tabs.Panel>

                {/* Tab 3: Media & thuyết minh */}
                <Tabs.Panel value="media">
                  <Stack gap="md">
                    <Alert icon={<IconInfoCircle size={18} />} color="blue" variant="light">
                      <Text size="sm">
                        Chọn media đã tải lên ở trang <strong>Media</strong>. Khi gửi duyệt: media phải đủ nguồn, tác
                        giả, giấy phép; có ảnh thì cần alt text cả hai ngôn ngữ; mỗi audio cần lời thuyết minh và phụ đề
                        cùng ngôn ngữ. Bỏ chọn một slot chỉ tháo media khỏi hiện vật, không xóa tệp.
                      </Text>
                    </Alert>

                    <Card withBorder p="sm" radius="xs" bg="gray.0">
                      <Text fw={600} size="sm" mb="xs">
                        1. Model 3D & hình ảnh
                      </Text>
                      <Stack gap="xs">
                        <MediaSlotSelect kind="model" label="Model 3D (GLB)" {...slotProps('modelId')} />
                        <MediaSlotSelect kind="image" label="Hình ảnh hiện vật" {...slotProps('imageId')} />
                        <Grid gutter="xs">
                          <Grid.Col span={6}>
                            <TextInput
                              label="Alt text ảnh (Tiếng Việt)"
                              description="Bắt buộc khi có ảnh"
                              maxLength={240}
                              {...form.getInputProps('altTextVi')}
                            />
                          </Grid.Col>
                          <Grid.Col span={6}>
                            <TextInput
                              label="Alt text ảnh (Tiếng Anh)"
                              description="Required when an image is attached"
                              maxLength={240}
                              {...form.getInputProps('altTextEn')}
                            />
                          </Grid.Col>
                        </Grid>
                      </Stack>
                    </Card>

                    <Card withBorder p="sm" radius="xs" bg="gray.0">
                      <Text fw={600} size="sm" mb="xs">
                        2. Thuyết minh tiếng Việt
                      </Text>
                      <Stack gap="xs">
                        <MediaSlotSelect kind="audio" label="Audio thuyết minh (MP3)" {...slotProps('audioViId')} />
                        <MediaSlotSelect kind="subtitle" label="Phụ đề (WebVTT)" {...slotProps('subtitleViId')} />
                        <Textarea
                          label="Lời thuyết minh (transcript)"
                          autosize
                          minRows={3}
                          maxRows={10}
                          maxLength={10000}
                          {...form.getInputProps('transcriptVi')}
                        />
                      </Stack>
                    </Card>

                    <Card withBorder p="sm" radius="xs" bg="gray.0">
                      <Text fw={600} size="sm" mb="xs">
                        3. English narration
                      </Text>
                      <Stack gap="xs">
                        <MediaSlotSelect kind="audio" label="Audio guide (MP3)" {...slotProps('audioEnId')} />
                        <MediaSlotSelect kind="subtitle" label="Subtitles (WebVTT)" {...slotProps('subtitleEnId')} />
                        <Textarea
                          label="Transcript"
                          autosize
                          minRows={3}
                          maxRows={10}
                          maxLength={10000}
                          {...form.getInputProps('transcriptEn')}
                        />
                      </Stack>
                    </Card>
                  </Stack>
                </Tabs.Panel>

                {/* Tab 4: Hotspots */}
                <Tabs.Panel value="hotspots">
                  <ExhibitHotspotsFormSection form={form} modelId={form.values.modelId} />
                </Tabs.Panel>

                {/* Tab 5: Bản dịch */}
                <Tabs.Panel value="translations">
                  <ExhibitTranslationsPanel
                    translations={form.values.translations}
                    hotspots={form.values.hotspots}
                    source={{
                      name: form.values.nameVi,
                      description: form.values.descriptionVi,
                      transcript: form.values.transcriptVi,
                      altText: form.values.altTextVi,
                    }}
                    getInputProps={form.getInputProps}
                  />
                </Tabs.Panel>
              </Tabs>

              <Divider my="sm" />

              <Flex justify="flex-end" gap="sm">
                <Button variant="default" disabled={isSaving} onClick={onClose}>
                  Hủy bỏ
                </Button>
                <Button type="submit" loading={isSaving} disabled={autosave.status === 'saving'}>
                  {editing ? 'Lưu thay đổi' : 'Tạo bản nháp'}
                </Button>
              </Flex>
            </Stack>
          </form>
        </>
      )}
    </Drawer>
  );
}
