// Phone notifications for reminders and warranties (requirement R8).
//
// These are local notifications scheduled on the phone, so they work offline and in
// Expo Go. They are not available on the web version.
//
// We keep it simple: whenever reminders or warranties change, cancel everything we
// scheduled and schedule the upcoming ones again.

import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { Item, PaperDocument, Reminder } from '@/data/types';
import { addDays, daysUntil, formatDate, fromISO } from '@/lib/dates';

export const notificationsSupported = Platform.OS !== 'web';

const CHANNEL_ID = 'reminders';
/** Reminders arrive at 9:00 in the morning on the day. */
const NOTIFY_HOUR = 9;
/** Warranty reminders arrive this many days before the warranty ends. */
export const WARRANTY_NOTICE_DAYS = 7;

let configured = false;

export function configureNotifications() {
  if (!notificationsSupported || configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Reminders',
      importance: AndroidImportance.HIGH,
    }).catch(() => undefined);
  }
}

export async function notificationsAllowed(): Promise<boolean> {
  if (!notificationsSupported) return false;
  const status = await Notifications.getPermissionsAsync();
  return status.granted;
}

/** Asks for permission (only shows the system prompt the first time). */
export async function askForNotifications(): Promise<boolean> {
  if (!notificationsSupported) return false;
  if (await notificationsAllowed()) return true;
  const result = await Notifications.requestPermissionsAsync();
  return result.granted;
}

type Planned = { id: string; title: string; body: string; at: Date };

/** Works out which notifications should exist. Exported for testing. */
export function planNotifications(reminders: Reminder[], documents: PaperDocument[], items: Item[]): Planned[] {
  const itemName = (id?: string) => items.find((i) => i.id === id)?.name;
  const at = (iso: string) => {
    const d = fromISO(iso);
    d.setHours(NOTIFY_HOUR, 0, 0, 0);
    return d;
  };
  const now = Date.now();
  const plans: Planned[] = [];

  for (const r of reminders) {
    plans.push({
      id: `reminder-${r.id}`,
      title: r.label,
      body: `Due today${itemName(r.itemId) ? ` for your ${itemName(r.itemId)!.toLowerCase()}` : ''}. Open Paper Trail to see its history.`,
      at: at(r.due),
    });
  }
  for (const d of documents) {
    if (d.kind !== 'warranty' || !d.remind || !d.expires || daysUntil(d.expires) < 0) continue;
    plans.push({
      id: `warranty-${d.id}`,
      title: `${d.title} ends soon`,
      body: `It ends ${formatDate(d.expires)}. If anything needs fixing, now is the time to use it.`,
      at: at(addDays(d.expires, -WARRANTY_NOTICE_DAYS)),
    });
  }
  return plans.filter((p) => p.at.getTime() > now);
}

/** Replaces all scheduled notifications with the current plan. Does nothing without permission. */
export async function syncNotifications(reminders: Reminder[], documents: PaperDocument[], items: Item[]): Promise<void> {
  if (!(await notificationsAllowed())) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const p of planNotifications(reminders, documents, items)) {
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content: { title: p.title, body: p.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: p.at,
        channelId: CHANNEL_ID,
      },
    });
  }
}
