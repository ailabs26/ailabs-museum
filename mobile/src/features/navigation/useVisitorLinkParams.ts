import { useRoute, type RouteProp } from '@react-navigation/native';

type VisitorRoute = RouteProp<Record<string, Record<string, unknown>>>;

export function useVisitorLinkParams(): Record<string, unknown> {
  // Expo Router has already decoded the navigation state. Read it before its local-search hook decodes values again.
  return useRoute<VisitorRoute>().params ?? {};
}
