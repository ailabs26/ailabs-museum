import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { MuseumDisplay } from './museumTypes';

/** Kích thước sàn phòng 3D (m), gốc tọa độ ở giữa phòng. */
const ROOM = { width: 14, depth: 16 };
const TARGET = 44;

/** Đổi vị trí trong phòng sang tỉ lệ 0–1 trên sơ đồ; điểm đặt lệch ra ngoài được kéo về mép. */
export function toPlanPoint([x, , z]: readonly [number, number, number]) {
  const clamp = (value: number) => Math.max(0.04, Math.min(value, 0.96));
  return { x: clamp(x / ROOM.width + 0.5), y: clamp(z / ROOM.depth + 0.5) };
}

/** Sơ đồ mặt bằng: mỗi chấm là một hiện vật, chạm để tới đó. Danh sách bên dưới là lối thay thế khi các chấm sát nhau. */
export function RoomMinimap({ displays, selectedId, onSelect }: {
  displays: readonly MuseumDisplay[]; selectedId: string | null; onSelect: (id: string) => void;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View testID="room-minimap" accessibilityLabel={t('ui.minimap.aria', 'Sơ đồ mặt bằng phòng trưng bày')}
      onLayout={(event) => setSize(event.nativeEvent.layout)}
      style={[styles.plan, { borderColor: theme.controlBorder, backgroundColor: theme.background }]}>
      {displays.map((item, index) => {
        const point = toPlanPoint(item.position);
        const selected = item.id === selectedId;
        return (
          <Pressable key={item.id} testID={`minimap-${item.id}`} accessibilityRole="button" accessibilityState={{ selected }}
            accessibilityLabel={t('ui.minimap.go-to', 'Đi tới {name}', { name: item.title })} onPress={() => onSelect(item.id)}
            style={[styles.target, { left: point.x * size.width - TARGET / 2, top: point.y * size.height - TARGET / 2 }]}>
            <View style={[styles.dot, { backgroundColor: selected ? theme.action : theme.paper, borderColor: theme.bronze }]}>
              <Text allowFontScaling={false} style={[theme.type.label, styles.number, { color: selected ? theme.onAction : theme.ink }]}>{index + 1}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  plan: { width: '100%', maxWidth: 360, alignSelf: 'center', aspectRatio: ROOM.width / ROOM.depth, borderWidth: 2 },
  target: { position: 'absolute', width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 11, lineHeight: 14 },
});
