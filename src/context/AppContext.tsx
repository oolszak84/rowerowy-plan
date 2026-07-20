import React, {
  PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { buildRidePlan } from '../domain/planner';
import {
  deleteProduct as deleteStoredProduct,
  initializeRepository,
  listPlans,
  listProducts,
  listSessions,
  loadActiveSession,
  loadProfile,
  loadSensors,
  resetDemoData,
  savePlan,
  saveProduct as saveStoredProduct,
  saveProfile as saveStoredProfile,
  saveSensors,
  saveSession,
} from '../storage/database';
import {
  ConsumptionLog,
  PlanEvent,
  Product,
  Profile,
  RideInput,
  RidePlan,
  RideSession,
  SavedSensor,
} from '../types';
import { createId } from '../utils/format';

interface AppContextValue {
  loading: boolean;
  error: string | null;
  profile: Profile;
  products: Product[];
  plans: RidePlan[];
  sessions: RideSession[];
  activeSession: RideSession | null;
  savedSensors: SavedSensor[];
  activePlan: RidePlan | null;
  refresh: () => Promise<void>;
  updateProfile: (profile: Profile) => Promise<void>;
  upsertProduct: (product: Product) => Promise<void>;
  removeProduct: (productId: string) => Promise<void>;
  createPlan: (input: RideInput) => Promise<RidePlan>;
  beginRide: (plan: RidePlan, gpsEnabled: boolean) => Promise<RideSession>;
  updateSession: (session: RideSession) => Promise<void>;
  recordEvent: (event: PlanEvent, status: ConsumptionLog['status']) => Promise<RideSession | null>;
  completeRide: (session: RideSession) => Promise<void>;
  updateSavedSensors: (sensors: SavedSensor[]) => Promise<void>;
  resetAll: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: PropsWithChildren) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile>({
    id: 'profile_main',
    name: '',
    weightKg: 75,
    ftpW: null,
    maxHeartRate: null,
    carbToleranceGPerHour: 60,
    sweatRateMlPerHour: null,
    sweatSodiumMgPerLiter: null,
    wheelCircumferenceMm: 2105,
    speechEnabled: true,
    notificationsEnabled: true,
    adultHealthyUserConfirmed: false,
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [plans, setPlans] = useState<RidePlan[]>([]);
  const [sessions, setSessions] = useState<RideSession[]>([]);
  const [activeSession, setActiveSession] = useState<RideSession | null>(null);
  const [savedSensors, setSavedSensors] = useState<SavedSensor[]>([]);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      await initializeRepository();
      const [nextProfile, nextProducts, nextPlans, nextSessions, nextActive, nextSensors] =
        await Promise.all([
          loadProfile(),
          listProducts(),
          listPlans(),
          listSessions(),
          loadActiveSession(),
          loadSensors(),
        ]);
      setProfile(nextProfile);
      setProducts(nextProducts);
      setPlans(nextPlans);
      setSessions(nextSessions);
      setActiveSession(nextActive);
      setSavedSensors(nextSensors);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Nie udało się wczytać danych aplikacji.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const updateProfile = useCallback(async (nextProfile: Profile) => {
    await saveStoredProfile(nextProfile);
    setProfile(nextProfile);
  }, []);

  const upsertProduct = useCallback(async (product: Product) => {
    await saveStoredProduct(product);
    setProducts((current) =>
      [...current.filter((item) => item.id !== product.id), product].sort((a, b) =>
        a.name.localeCompare(b.name, 'pl'),
      ),
    );
  }, []);

  const removeProduct = useCallback(async (productId: string) => {
    await deleteStoredProduct(productId);
    setProducts((current) => current.filter((product) => product.id !== productId));
  }, []);

  const createPlan = useCallback(
    async (input: RideInput) => {
      const plan = buildRidePlan(input, profile, products);
      await savePlan(plan);
      setPlans((current) => [plan, ...current]);
      return plan;
    },
    [products, profile],
  );

  const beginRide = useCallback(async (plan: RidePlan, gpsEnabled: boolean) => {
    const startedAt = new Date().toISOString();
    const session: RideSession = {
      id: createId('session'),
      planId: plan.id,
      title: plan.input.title,
      startedAt,
      endedAt: null,
      pausedAt: null,
      pausedSeconds: 0,
      status: 'recording',
      consumption: [],
      alertedEventIds: [],
      distanceM: 0,
      ascentM: 0,
      elapsedSeconds: 0,
      averageSpeedKph: 0,
      averageHeartRate: null,
      averagePowerW: null,
      gpsEnabled,
      note: '',
    };
    const activePlan: RidePlan = { ...plan, status: 'active' };
    await Promise.all([saveSession(session), savePlan(activePlan)]);
    setActiveSession(session);
    setSessions((current) => [session, ...current.filter((item) => item.id !== session.id)]);
    setPlans((current) => current.map((item) => (item.id === plan.id ? activePlan : item)));
    return session;
  }, []);

  const updateSession = useCallback(async (session: RideSession) => {
    await saveSession(session);
    setActiveSession(session.status === 'completed' ? null : session);
    setSessions((current) => [session, ...current.filter((item) => item.id !== session.id)]);
  }, []);

  const recordEvent = useCallback(
    async (event: PlanEvent, status: ConsumptionLog['status']) => {
      if (!activeSession) return null;
      if (activeSession.consumption.some((log) => log.eventId === event.id)) return activeSession;
      const log: ConsumptionLog = {
        id: createId('intake'),
        eventId: event.id,
        productId: event.productId,
        plannedMinute: event.minute,
        recordedAt: new Date().toISOString(),
        status,
        carbsG: status === 'consumed' ? event.carbsG : 0,
        fluidMl: status === 'consumed' ? event.fluidMl : 0,
        sodiumMg: status === 'consumed' ? event.sodiumMg : 0,
        caffeineMg: status === 'consumed' ? event.caffeineMg : 0,
      };
      const session = { ...activeSession, consumption: [...activeSession.consumption, log] };
      await saveSession(session);
      setActiveSession(session);
      setSessions((current) => [session, ...current.filter((item) => item.id !== session.id)]);

      if (status === 'consumed' && event.productId) {
        const product = products.find((item) => item.id === event.productId);
        if (product && product.stock > 0) {
          const updated = { ...product, stock: product.stock - 1 };
          await saveStoredProduct(updated);
          setProducts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        }
      }
      return session;
    },
    [activeSession, products],
  );

  const completeRide = useCallback(async (session: RideSession) => {
    const completed: RideSession = {
      ...session,
      status: 'completed',
      endedAt: session.endedAt ?? new Date().toISOString(),
      pausedAt: null,
    };
    const plan = plans.find((item) => item.id === session.planId);
    await saveSession(completed);
    if (plan) await savePlan({ ...plan, status: 'completed' });
    setActiveSession(null);
    setSessions((current) => [completed, ...current.filter((item) => item.id !== completed.id)]);
    setPlans((current) =>
      current.map((item) => (item.id === session.planId ? { ...item, status: 'completed' } : item)),
    );
  }, [plans]);

  const updateSavedSensors = useCallback(async (sensors: SavedSensor[]) => {
    await saveSensors(sensors);
    setSavedSensors(sensors);
  }, []);

  const resetAll = useCallback(async () => {
    setLoading(true);
    await resetDemoData();
    await refresh();
  }, [refresh]);

  const activePlan = useMemo(() => {
    if (activeSession) return plans.find((plan) => plan.id === activeSession.planId) ?? null;
    return plans.find((plan) => plan.status === 'planned' || plan.status === 'active') ?? null;
  }, [activeSession, plans]);

  const value = useMemo<AppContextValue>(
    () => ({
      loading,
      error,
      profile,
      products,
      plans,
      sessions,
      activeSession,
      savedSensors,
      activePlan,
      refresh,
      updateProfile,
      upsertProduct,
      removeProduct,
      createPlan,
      beginRide,
      updateSession,
      recordEvent,
      completeRide,
      updateSavedSensors,
      resetAll,
    }),
    [
      activePlan,
      activeSession,
      beginRide,
      completeRide,
      createPlan,
      error,
      loading,
      plans,
      products,
      profile,
      recordEvent,
      refresh,
      removeProduct,
      resetAll,
      savedSensors,
      sessions,
      updateProfile,
      updateSavedSensors,
      updateSession,
      upsertProduct,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp musi być użyty wewnątrz AppProvider.');
  return context;
}
