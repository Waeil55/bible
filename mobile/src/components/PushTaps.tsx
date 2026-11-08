// Notifications from outside the app: a tapped church or class notice opens what it is about (whether the app was open,
// in the background or closed), notices that arrive while the app is open still show, and this phone's listing for
// push is kept fresh each time someone is signed in (lib/push.ts).
import { router } from 'expo-router';
import { useEffect } from 'react';

import { markRead } from '@/lib/church';
import { noticeLink, pushAvailable, refreshPush, type NoticeTarget } from '@/lib/push';
import { useApp } from '@/lib/store';

export function PushTaps() {
  const uid = useApp((s) => s.session?.userId);
  useEffect(() => {
    if (uid) void refreshPush().catch(() => undefined);
  }, [uid]);

  useEffect(() => {
    if (!pushAvailable) return;
    let gone = false;
    let sub: { remove(): void } | undefined;
    const open = (data: unknown) => {
      const n = (data || {}) as NoticeTarget & { nid?: string };
      if (!n.kind) return; // the daily reading reminder only opens the app
      if (n.nid) void markRead(n.nid).catch(() => undefined);
      const href = noticeLink(n) ?? '/notifications';
      // after the navigator is in place, also when the tap is what started the app
      setTimeout(() => router.push(href), 50);
    };
    import('expo-notifications')
      .then((N) => {
        if (gone) return;
        N.setNotificationHandler({
          handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
        });
        const last = N.getLastNotificationResponse();
        if (last) {
          N.clearLastNotificationResponse();
          open(last.notification.request.content.data);
        }
        sub = N.addNotificationResponseReceivedListener((r) => {
          N.clearLastNotificationResponse();
          open(r.notification.request.content.data);
        });
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      sub?.remove();
    };
  }, []);
  return null;
}
