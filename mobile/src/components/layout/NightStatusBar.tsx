import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';

/** Chữ thanh trạng thái màu sáng khi màn đang mở có vùng tối ở trên cùng; rời màn thì trả về mặc định. */
export function NightStatusBar() {
  return useIsFocused() ? <StatusBar style="light" /> : null;
}
