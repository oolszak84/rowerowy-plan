import { decode } from 'base-64';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  BleError,
  BleManager,
  Characteristic,
  Device,
  Subscription,
} from 'react-native-ble-plx';
import { DiscoveredSensor, SavedSensor, SensorReadings } from '../types';

const HEART_RATE_SERVICE = '180d';
const HEART_RATE_MEASUREMENT = '2a37';
const CYCLING_POWER_SERVICE = '1818';
const CYCLING_POWER_MEASUREMENT = '2a63';
const CSC_SERVICE = '1816';
const CSC_MEASUREMENT = '2a5b';

const SERVICE_FILTERS = [HEART_RATE_SERVICE, CYCLING_POWER_SERVICE, CSC_SERVICE];

interface CscState {
  wheelRevolutions?: number;
  wheelEventTime?: number;
  crankRevolutions?: number;
  crankEventTime?: number;
}

type ReadingListener = (readings: SensorReadings) => void;

function byteArray(characteristic: Characteristic): number[] {
  if (!characteristic.value) return [];
  return Array.from(decode(characteristic.value), (character) => character.charCodeAt(0));
}

function uint16(bytes: number[], offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function int16(bytes: number[], offset: number): number {
  const value = uint16(bytes, offset);
  return value > 0x7fff ? value - 0x10000 : value;
}

function uint32(bytes: number[], offset: number): number {
  return (
    ((bytes[offset] ?? 0) |
      ((bytes[offset + 1] ?? 0) << 8) |
      ((bytes[offset + 2] ?? 0) << 16) |
      ((bytes[offset + 3] ?? 0) << 24)) >>>
    0
  );
}

function rolloverDelta(current: number, previous: number, rollover: number): number {
  return current >= previous ? current - previous : current + rollover - previous;
}

class CyclingBleService {
  private manager: BleManager | null = null;
  private listeners = new Set<ReadingListener>();
  private monitors = new Map<string, Subscription[]>();
  private connectedDevices = new Map<string, Device>();
  private cscState = new Map<string, CscState>();
  private wheelCircumferenceM = 2.105;
  private scanTimer: ReturnType<typeof setTimeout> | null = null;
  private readings: SensorReadings = {
    heartRate: null,
    power: null,
    cadence: null,
    speedKph: null,
    updatedAt: null,
  };

  private getManager(): BleManager {
    if (!this.manager) this.manager = new BleManager();
    return this.manager;
  }

  setWheelCircumference(millimeters: number): void {
    this.wheelCircumferenceM = Math.max(1, millimeters / 1000);
  }

  subscribe(listener: ReadingListener): () => void {
    this.listeners.add(listener);
    listener(this.readings);
    return () => this.listeners.delete(listener);
  }

  private publish(patch: Partial<SensorReadings>): void {
    this.readings = { ...this.readings, ...patch, updatedAt: Date.now() };
    this.listeners.forEach((listener) => listener(this.readings));
  }

  async requestPermissions(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    if (Platform.Version >= 31) {
      const result = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      ]);
      return (
        result[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === PermissionsAndroid.RESULTS.GRANTED &&
        result[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === PermissionsAndroid.RESULTS.GRANTED
      );
    }
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }

  async scan(
    onChange: (devices: DiscoveredSensor[]) => void,
    onError: (message: string) => void,
  ): Promise<() => void> {
    const granted = await this.requestPermissions();
    if (!granted) throw new Error('Brak zgody na wyszukiwanie urządzeń Bluetooth.');
    const manager = this.getManager();
    const discovered = new Map<string, DiscoveredSensor>();
    manager.stopDeviceScan();

    const stop = () => {
      manager.stopDeviceScan();
      if (this.scanTimer) clearTimeout(this.scanTimer);
      this.scanTimer = null;
    };

    manager.startDeviceScan(SERVICE_FILTERS, { allowDuplicates: false }, (error, device) => {
      if (error) {
        stop();
        onError(this.friendlyError(error));
        return;
      }
      if (!device) return;
      discovered.set(device.id, {
        id: device.id,
        name: device.name || device.localName || 'Czujnik bez nazwy',
        rssi: device.rssi,
        connecting: false,
        connected: this.connectedDevices.has(device.id),
      });
      onChange([...discovered.values()].sort((a, b) => (b.rssi ?? -999) - (a.rssi ?? -999)));
    });

    this.scanTimer = setTimeout(stop, 15_000);
    return stop;
  }

  async connect(deviceId: string): Promise<SavedSensor> {
    const manager = this.getManager();
    const device = await manager.connectToDevice(deviceId, { timeout: 12_000 });
    const ready = await device.discoverAllServicesAndCharacteristics();
    this.connectedDevices.set(deviceId, ready);
    ready.onDisconnected(() => {
      this.connectedDevices.delete(deviceId);
      this.removeMonitors(deviceId);
    });

    const services = await ready.services();
    const serviceIds = services.map((service) => service.uuid.toLowerCase());
    const kinds: SavedSensor['kinds'] = [];
    const subscriptions: Subscription[] = [];

    if (serviceIds.some((uuid) => uuid.includes(HEART_RATE_SERVICE))) {
      kinds.push('heartRate');
      subscriptions.push(
        ready.monitorCharacteristicForService(
          HEART_RATE_SERVICE,
          HEART_RATE_MEASUREMENT,
          (error, characteristic) => {
            if (!error && characteristic) this.handleHeartRate(characteristic);
          },
        ),
      );
    }
    if (serviceIds.some((uuid) => uuid.includes(CYCLING_POWER_SERVICE))) {
      kinds.push('power');
      subscriptions.push(
        ready.monitorCharacteristicForService(
          CYCLING_POWER_SERVICE,
          CYCLING_POWER_MEASUREMENT,
          (error, characteristic) => {
            if (!error && characteristic) this.handlePower(characteristic);
          },
        ),
      );
    }
    if (serviceIds.some((uuid) => uuid.includes(CSC_SERVICE))) {
      kinds.push('cadence', 'speed');
      subscriptions.push(
        ready.monitorCharacteristicForService(CSC_SERVICE, CSC_MEASUREMENT, (error, characteristic) => {
          if (!error && characteristic) this.handleCsc(deviceId, characteristic);
        }),
      );
    }

    if (kinds.length === 0) {
      await manager.cancelDeviceConnection(deviceId);
      throw new Error('To urządzenie nie udostępnia pulsu, mocy, prędkości ani kadencji.');
    }
    this.monitors.set(deviceId, subscriptions);
    return { id: deviceId, name: ready.name || ready.localName || 'Czujnik rowerowy', kinds };
  }

  async reconnect(sensors: SavedSensor[]): Promise<void> {
    for (const sensor of sensors) {
      if (this.connectedDevices.has(sensor.id)) continue;
      try {
        await this.connect(sensor.id);
      } catch {
        // Pozostawiamy jazdę w trybie GPS; użytkownik może połączyć czujnik ręcznie.
      }
    }
  }

  async disconnect(deviceId: string): Promise<void> {
    this.removeMonitors(deviceId);
    this.connectedDevices.delete(deviceId);
    const manager = this.getManager();
    try {
      await manager.cancelDeviceConnection(deviceId);
    } catch {
      // Urządzenie mogło już zakończyć połączenie.
    }
  }

  isConnected(deviceId: string): boolean {
    return this.connectedDevices.has(deviceId);
  }

  private removeMonitors(deviceId: string): void {
    this.monitors.get(deviceId)?.forEach((subscription) => subscription.remove());
    this.monitors.delete(deviceId);
    this.cscState.delete(deviceId);
  }

  private handleHeartRate(characteristic: Characteristic): void {
    const bytes = byteArray(characteristic);
    if (bytes.length < 2) return;
    const value = bytes[0] & 0x01 ? uint16(bytes, 1) : bytes[1];
    if (value >= 25 && value <= 240) this.publish({ heartRate: value });
  }

  private handlePower(characteristic: Characteristic): void {
    const bytes = byteArray(characteristic);
    if (bytes.length < 4) return;
    const value = int16(bytes, 2);
    if (value >= -200 && value <= 3000) this.publish({ power: Math.max(0, value) });
  }

  private handleCsc(deviceId: string, characteristic: Characteristic): void {
    const bytes = byteArray(characteristic);
    if (bytes.length < 1) return;
    const flags = bytes[0];
    let offset = 1;
    const previous = this.cscState.get(deviceId) ?? {};
    const next: CscState = { ...previous };

    if (flags & 0x01 && bytes.length >= offset + 6) {
      const revolutions = uint32(bytes, offset);
      const eventTime = uint16(bytes, offset + 4);
      if (previous.wheelRevolutions !== undefined && previous.wheelEventTime !== undefined) {
        const revolutionDelta = rolloverDelta(revolutions, previous.wheelRevolutions, 2 ** 32);
        const timeDelta = rolloverDelta(eventTime, previous.wheelEventTime, 65_536) / 1024;
        if (timeDelta > 0 && revolutionDelta <= 20) {
          this.publish({ speedKph: (revolutionDelta * this.wheelCircumferenceM * 3.6) / timeDelta });
        }
      }
      next.wheelRevolutions = revolutions;
      next.wheelEventTime = eventTime;
      offset += 6;
    }

    if (flags & 0x02 && bytes.length >= offset + 4) {
      const revolutions = uint16(bytes, offset);
      const eventTime = uint16(bytes, offset + 2);
      if (previous.crankRevolutions !== undefined && previous.crankEventTime !== undefined) {
        const revolutionDelta = rolloverDelta(revolutions, previous.crankRevolutions, 65_536);
        const timeDelta = rolloverDelta(eventTime, previous.crankEventTime, 65_536) / 1024;
        if (timeDelta > 0 && revolutionDelta <= 10) {
          this.publish({ cadence: (revolutionDelta * 60) / timeDelta });
        }
      }
      next.crankRevolutions = revolutions;
      next.crankEventTime = eventTime;
    }
    this.cscState.set(deviceId, next);
  }

  private friendlyError(error: BleError): string {
    if (error.errorCode === 102) return 'Bluetooth jest wyłączony. Włącz go i spróbuj ponownie.';
    if (error.errorCode === 201) return 'Nie udało się połączyć z czujnikiem.';
    return error.message || 'Wystąpił błąd Bluetooth.';
  }
}

export const cyclingBle = new CyclingBleService();
