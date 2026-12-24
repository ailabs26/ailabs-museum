import { Redirect } from 'expo-router';

/** Liên kết cũ tới danh sách phòng, nay nằm ở tab Tham quan. */
export default function LegacyRoomsRoute() {
  return <Redirect href="/tour" />;
}
