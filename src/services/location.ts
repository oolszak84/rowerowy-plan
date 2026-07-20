import * as Location from 'expo-location';
import { addLocationPoints, saveActiveSessionId } from '../storage/database';
import { LocationPoint } from '../types';
import { LOCATION_TASK_NAME } from './locationTask';

let foregroundSubscription: Location.LocationSubscription | null = null;

export interface TrackingResult {
  started: boolean;
  background: boolean;
  message: string;
}

async function startForegroundFallback(sessionId: string): Promise<void> {
  foregroundSubscription?.remove();
  foregroundSubscription = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.BestForNavigation,
      distanceInterval: 8,
      timeInterval: 4000,
    },
    async (location) => {
      const point: LocationPoint = {
        sessionId,
        timestamp: location.timestamp,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        altitude: location.coords.altitude,
        accuracy: location.coords.accuracy,
        speedMps: location.coords.speed,
      };
      await addLocationPoints([point]);
    },
  );
}

export async function startLocationTracking(sessionId: string): Promise<TrackingResult> {
  await saveActiveSessionId(sessionId);
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (foreground.status !== Location.PermissionStatus.GRANTED) {
    return {
      started: false,
      background: false,
      message: 'Brak zgody na lokalizację. Jazda zostanie zapisana bez trasy i dystansu GPS.',
    };
  }

  let backgroundGranted = false;
  try {
    const background = await Location.requestBackgroundPermissionsAsync();
    backgroundGranted = background.status === Location.PermissionStatus.GRANTED;
  } catch {
    backgroundGranted = false;
  }

  if (backgroundGranted) {
    const alreadyStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (!alreadyStarted) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.BestForNavigation,
        activityType: Location.ActivityType.Fitness,
        timeInterval: 4000,
        distanceInterval: 8,
        deferredUpdatesDistance: 20,
        deferredUpdatesInterval: 10000,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Rowerowy Plan zapisuje jazdę',
          notificationBody: 'GPS działa w tle. Dotknij, aby wrócić do treningu.',
          killServiceOnDestroy: false,
        },
      });
    }
    return { started: true, background: true, message: 'GPS działa także przy zgaszonym ekranie.' };
  }

  await startForegroundFallback(sessionId);
  return {
    started: true,
    background: false,
    message: 'GPS działa tylko przy otwartej aplikacji. Zezwól na lokalizację „Zawsze”, aby działał w tle.',
  };
}

export async function stopLocationTracking(): Promise<void> {
  foregroundSubscription?.remove();
  foregroundSubscription = null;
  try {
    const started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (started) await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
  } finally {
    await saveActiveSessionId(null);
  }
}
