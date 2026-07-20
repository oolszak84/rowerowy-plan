import * as SQLite from 'expo-sqlite';
import { DEMO_PRODUCTS, DEMO_PROFILE } from '../data/demo';
import {
  LocationPoint,
  Product,
  Profile,
  RidePlan,
  RideSession,
  SavedSensor,
} from '../types';

const DATABASE_NAME = 'rowerowy-plan.db';
let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  const database = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY NOT NULL,
      status TEXT NOT NULL,
      started_at TEXT NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS location_points (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      timestamp INTEGER NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      altitude REAL,
      accuracy REAL,
      speed_mps REAL,
      UNIQUE(session_id, timestamp, latitude, longitude)
    );
    CREATE INDEX IF NOT EXISTS location_points_session_idx
      ON location_points(session_id, timestamp);
  `);
  return database;
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) databasePromise = openDatabase();
  return databasePromise;
}

async function getSetting<T>(key: string): Promise<T | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return row ? (JSON.parse(row.value) as T) : null;
}

async function setSetting<T>(key: string, value: T): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    key,
    JSON.stringify(value),
  );
}

export async function initializeRepository(): Promise<void> {
  const database = await getDatabase();
  const seeded = await getSetting<boolean>('demo_seeded_v1');
  if (seeded) return;

  await database.withExclusiveTransactionAsync(async (transaction) => {
    for (const product of DEMO_PRODUCTS) {
      await transaction.runAsync(
        'INSERT OR IGNORE INTO products (id, name, data) VALUES (?, ?, ?)',
        product.id,
        product.name,
        JSON.stringify(product),
      );
    }
    await transaction.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      'profile',
      JSON.stringify(DEMO_PROFILE),
    );
    await transaction.runAsync(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      'demo_seeded_v1',
      JSON.stringify(true),
    );
  });
}

export async function loadProfile(): Promise<Profile> {
  return (await getSetting<Profile>('profile')) ?? DEMO_PROFILE;
}

export async function saveProfile(profile: Profile): Promise<void> {
  await setSetting('profile', profile);
}

export async function listProducts(): Promise<Product[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ data: string }>('SELECT data FROM products ORDER BY name COLLATE NOCASE');
  return rows.map((row) => JSON.parse(row.data) as Product);
}

export async function saveProduct(product: Product): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO products (id, name, data) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data`,
    product.id,
    product.name,
    JSON.stringify(product),
  );
}

export async function deleteProduct(productId: string): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM products WHERE id = ?', productId);
}

export async function savePlan(plan: RidePlan): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO plans (id, status, created_at, data) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET status = excluded.status, data = excluded.data`,
    plan.id,
    plan.status,
    plan.createdAt,
    JSON.stringify(plan),
  );
}

export async function listPlans(): Promise<RidePlan[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ data: string }>('SELECT data FROM plans ORDER BY created_at DESC');
  return rows.map((row) => JSON.parse(row.data) as RidePlan);
}

export async function saveSession(session: RideSession): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO sessions (id, status, started_at, data) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET status = excluded.status, data = excluded.data`,
    session.id,
    session.status,
    session.startedAt,
    JSON.stringify(session),
  );
}

export async function listSessions(): Promise<RideSession[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ data: string }>('SELECT data FROM sessions ORDER BY started_at DESC');
  return rows.map((row) => JSON.parse(row.data) as RideSession);
}

export async function loadActiveSession(): Promise<RideSession | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<{ data: string }>(
    `SELECT data FROM sessions WHERE status IN ('recording', 'paused') ORDER BY started_at DESC LIMIT 1`,
  );
  return row ? (JSON.parse(row.data) as RideSession) : null;
}

export async function saveActiveSessionId(sessionId: string | null): Promise<void> {
  await setSetting('active_session_id', sessionId);
}

export async function loadActiveSessionId(): Promise<string | null> {
  return getSetting<string | null>('active_session_id');
}

export async function addLocationPoints(points: LocationPoint[]): Promise<void> {
  if (points.length === 0) return;
  const database = await getDatabase();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    for (const point of points) {
      await transaction.runAsync(
        `INSERT OR IGNORE INTO location_points
          (session_id, timestamp, latitude, longitude, altitude, accuracy, speed_mps)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        point.sessionId,
        point.timestamp,
        point.latitude,
        point.longitude,
        point.altitude,
        point.accuracy,
        point.speedMps,
      );
    }
  });
}

export async function listLocationPoints(sessionId: string): Promise<LocationPoint[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{
    session_id: string;
    timestamp: number;
    latitude: number;
    longitude: number;
    altitude: number | null;
    accuracy: number | null;
    speed_mps: number | null;
  }>(
    `SELECT session_id, timestamp, latitude, longitude, altitude, accuracy, speed_mps
     FROM location_points WHERE session_id = ? ORDER BY timestamp`,
    sessionId,
  );
  return rows.map((row) => ({
    sessionId: row.session_id,
    timestamp: row.timestamp,
    latitude: row.latitude,
    longitude: row.longitude,
    altitude: row.altitude,
    accuracy: row.accuracy,
    speedMps: row.speed_mps,
  }));
}

export async function saveSensors(sensors: SavedSensor[]): Promise<void> {
  await setSetting('saved_sensors', sensors);
}

export async function loadSensors(): Promise<SavedSensor[]> {
  return (await getSetting<SavedSensor[]>('saved_sensors')) ?? [];
}

export async function resetDemoData(): Promise<void> {
  const database = await getDatabase();
  await database.withExclusiveTransactionAsync(async (transaction) => {
    await transaction.runAsync('DELETE FROM products');
    await transaction.runAsync('DELETE FROM plans');
    await transaction.runAsync('DELETE FROM sessions');
    await transaction.runAsync('DELETE FROM location_points');
    await transaction.runAsync('DELETE FROM settings');
  });
  await database.closeAsync();
  databasePromise = null;
  await initializeRepository();
}
