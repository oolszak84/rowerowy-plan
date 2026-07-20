import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import * as Speech from 'expo-speech';
import { PlanEvent, Profile } from '../types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function prepareNotifications(): Promise<boolean> {
  await Notifications.setNotificationChannelAsync('ride-reminders', {
    name: 'Przypomnienia podczas jazdy',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
    sound: 'default',
  });
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
  return permission.granted;
}

export async function scheduleRideReminders(
  sessionId: string,
  startedAt: Date,
  events: PlanEvent[],
): Promise<void> {
  const granted = await prepareNotifications();
  if (!granted) return;
  for (const event of events) {
    const date = new Date(startedAt.getTime() + event.minute * 60_000);
    if (date.getTime() <= Date.now() + 1000) continue;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: event.title,
        body: event.detail,
        sound: 'default',
        data: { sessionId, eventId: event.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
        channelId: 'ride-reminders',
      },
    });
  }
}

export async function cancelRideReminders(sessionId: string): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const matching = scheduled.filter((item) => item.content.data?.sessionId === sessionId);
  await Promise.all(matching.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)));
}

export async function announceEvent(event: PlanEvent, profile: Profile): Promise<void> {
  await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  if (profile.speechEnabled) {
    Speech.stop();
    Speech.speak(`${event.title}. ${event.detail}`, {
      language: 'pl-PL',
      rate: 0.92,
      pitch: 1,
    });
  }
}
