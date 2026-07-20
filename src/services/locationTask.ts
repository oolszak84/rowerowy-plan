import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { addLocationPoints, loadActiveSessionId } from '../storage/database';
import { LocationPoint } from '../types';

export const LOCATION_TASK_NAME = 'rowerowy-plan-background-location';

type LocationTaskData = {
  locations: Location.LocationObject[];
};

if (!TaskManager.isTaskDefined(LOCATION_TASK_NAME)) {
  TaskManager.defineTask<LocationTaskData>(LOCATION_TASK_NAME, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    const sessionId = await loadActiveSessionId();
    if (!sessionId) return;
    const points: LocationPoint[] = data.locations.map((location) => ({
      sessionId,
      timestamp: location.timestamp,
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      altitude: location.coords.altitude,
      accuracy: location.coords.accuracy,
      speedMps: location.coords.speed,
    }));
    await addLocationPoints(points);
  });
}
