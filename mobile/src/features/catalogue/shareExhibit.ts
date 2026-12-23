import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';

export type ShareOutcome = 'shared' | 'dismissed' | 'copied' | 'failed';

/** Liên kết rút gọn của hiện vật (`/e/<id>`, cùng đích với mã QR) theo scheme/origin của bản build hiện tại. */
export function buildExhibitShareUrl(exhibitId: string): string {
  return Linking.createURL(`/e/${encodeURIComponent(exhibitId)}`);
}

type ClipboardNavigator = { clipboard?: { writeText?: (text: string) => Promise<void> } };

async function copyOnWeb(text: string): Promise<boolean> {
  if (Platform.OS !== 'web') return false;
  const clipboard = (globalThis.navigator as ClipboardNavigator | undefined)?.clipboard;
  if (typeof clipboard?.writeText !== 'function') return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Mở bảng chia sẻ hệ thống cho hiện vật. Không bao giờ ném lỗi: trình duyệt không hỗ trợ Web Share
 * thì chép liên kết vào clipboard (`copied`); không làm được gì thì trả `failed` để nơi gọi báo cho khách.
 */
export async function shareExhibit({ exhibitId, name, message }: {
  exhibitId: string;
  name: string;
  /** Câu dẫn đã bản địa hóa, ví dụ "Khám phá {name} tại Aura Museum". */
  message: string;
}): Promise<ShareOutcome> {
  const url = buildExhibitShareUrl(exhibitId);
  try {
    const result = await Share.share(
      // iOS ghép `url` riêng; Android chỉ đọc `message` nên kèm liên kết vào nội dung.
      Platform.OS === 'ios' ? { title: name, message, url } : { title: name, message: `${message}\n${url}` },
      { dialogTitle: name, subject: name },
    );
    return result.action === Share.dismissedAction ? 'dismissed' : 'shared';
  } catch {
    return (await copyOnWeb(url)) ? 'copied' : 'failed';
  }
}
