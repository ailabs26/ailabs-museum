import { Redirect, useLocalSearchParams } from 'expo-router';

/** Liên kết cũ `/saved?tab=recent`, nay nằm ở tab Của tôi. */
export default function LegacySavedRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return <Redirect href={{ pathname: '/me', params: tab === 'recent' ? { tab } : {} }} />;
}
