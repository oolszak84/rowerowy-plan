import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card, EmptyState, Header, Metric, ProgressBar, Screen, SectionTitle } from '../components/ui';
import { useApp } from '../context/AppContext';
import { calculateRideMetrics } from '../domain/rideMetrics';
import { cyclingBle } from '../services/ble';
import { startLocationTracking, stopLocationTracking, TrackingResult } from '../services/location';
import { announceEvent, cancelRideReminders, scheduleRideReminders } from '../services/notifications';
import { listLocationPoints } from '../storage/database';
import { colors, radius, spacing } from '../theme';
import { AppTab, RideMetrics, RidePlan, RideSession, SensorReadings } from '../types';
import { formatDuration, formatShortDate } from '../utils/format';

const EMPTY_METRICS: RideMetrics = {
  distanceM: 0,
  ascentM: 0,
  movingSeconds: 0,
  averageSpeedKph: 0,
  currentSpeedKph: 0,
  accuracyM: null,
};

const EMPTY_READINGS: SensorReadings = {
  heartRate: null,
  power: null,
  cadence: null,
  speedKph: null,
  updatedAt: null,
};

function elapsedFor(session: RideSession, now = Date.now()): number {
  const started = new Date(session.startedAt).getTime();
  const currentPause = session.pausedAt ? now - new Date(session.pausedAt).getTime() : 0;
  return Math.max(0, Math.floor((now - started - session.pausedSeconds * 1000 - currentPause) / 1000));
}

function ReadyToRide({ plan, setTab }: { plan: RidePlan; setTab: (tab: AppTab) => void }) {
  const {
    beginRide,
    updateSession,
    profile,
    savedSensors,
  } = useApp();
  const [starting, setStarting] = useState(false);

  const performStart = async () => {
    try {
      setStarting(true);
      const session = await beginRide(plan, false);
      let tracking: TrackingResult = { started: false, background: false, message: '' };
      try {
        tracking = await startLocationTracking(session.id);
      } catch (caught) {
        tracking = {
          started: false,
          background: false,
          message: caught instanceof Error ? caught.message : 'GPS nie został uruchomiony.',
        };
      }
      const updated = { ...session, gpsEnabled: tracking.started };
      await updateSession(updated);
      cyclingBle.setWheelCircumference(profile.wheelCircumferenceMm);
      void cyclingBle.reconnect(savedSensors);
      if (profile.notificationsEnabled) {
        void scheduleRideReminders(session.id, new Date(session.startedAt), plan.events);
      }
      if (tracking.message) Alert.alert(tracking.started ? 'Jazda rozpoczęta' : 'Jazda bez GPS', tracking.message);
    } catch (caught) {
      Alert.alert('Nie udało się rozpocząć jazdy', caught instanceof Error ? caught.message : 'Spróbuj ponownie.');
    } finally {
      setStarting(false);
    }
  };

  const start = () => {
    Alert.alert(
      'Dlaczego lokalizacja „cały czas”?',
      'Tylko dzięki temu Android może zapisywać trasę i dystans po zgaszeniu ekranu. Dane GPS pozostają wyłącznie na Twoim telefonie. Za chwilę mogą otworzyć się ustawienia systemowe.',
      [
        { text: 'Anuluj', style: 'cancel' },
        { text: 'Rozumiem, rozpocznij', onPress: () => void performStart() },
      ],
    );
  };

  return (
    <Screen>
      <Header eyebrow="TRYB JAZDY" title="Gotowy do startu?" subtitle="Po uruchomieniu ekran możesz zgasić — GPS i przypomnienia będą działać w tle." />

      <Card tone="dark">
        <Text style={styles.readyEyebrow}>DZISIEJSZY PLAN</Text>
        <Text style={styles.readyTitle}>{plan.input.title}</Text>
        <Text style={styles.readySubtitle}>{formatShortDate(plan.input.startAt)} · {plan.input.distanceKm} km · {Math.floor(plan.input.durationMin / 60)} godz. {plan.input.durationMin % 60} min</Text>
        <View style={styles.readyMetrics}>
          <View><Text style={styles.readyMetricValue}>{plan.targets.carbsPerHourG} g</Text><Text style={styles.readyMetricLabel}>CHO / h</Text></View>
          <View><Text style={styles.readyMetricValue}>{plan.targets.fluidPerHourMl} ml</Text><Text style={styles.readyMetricLabel}>płyn / h</Text></View>
          <View><Text style={styles.readyMetricValue}>{plan.events.length}</Text><Text style={styles.readyMetricLabel}>alertów</Text></View>
        </View>
      </Card>

      <Card>
        <SectionTitle title="Przed startem" />
        <View style={styles.checklist}>
          <View style={styles.checkRow}><Ionicons color={colors.success} name="checkmark-circle" size={22} /><Text style={styles.checkText}>Plan i produkty są zapisane offline</Text></View>
          <View style={styles.checkRow}><Ionicons color={colors.success} name="checkmark-circle" size={22} /><Text style={styles.checkText}>GPS poprosi o dostęp przy pierwszym starcie</Text></View>
          <View style={styles.checkRow}><Ionicons color={savedSensors.length ? colors.success : colors.muted} name={savedSensors.length ? 'checkmark-circle' : 'remove-circle'} size={22} /><Text style={styles.checkText}>{savedSensors.length ? `${savedSensors.length} zapisane czujniki połączą się automatycznie` : 'Brak czujników — możesz jechać tylko z GPS'}</Text></View>
          <View style={styles.checkRow}><Ionicons color={colors.success} name="checkmark-circle" size={22} /><Text style={styles.checkText}>Alerty o jedzeniu i piciu są gotowe</Text></View>
        </View>
      </Card>

      <Button loading={starting} icon="play" label="Rozpocznij jazdę" onPress={start} />
      <Button variant="ghost" label="Zobacz lub zmień plan" onPress={() => setTab('plan')} />
      <Card tone="orange">
        <Text style={styles.safetyTitle}>Bezpieczeństwo przede wszystkim</Text>
        <Text style={styles.safetyText}>Nie obsługuj telefonu w ruchu. Alert dźwiękowy ma wystarczyć — potwierdź jedzenie dopiero w bezpiecznym miejscu.</Text>
      </Card>
    </Screen>
  );
}

function LiveRide({ session, plan }: { session: RideSession; plan: RidePlan }) {
  useKeepAwake();
  const {
    profile,
    savedSensors,
    updateSession,
    recordEvent,
    completeRide,
  } = useApp();
  const [now, setNow] = useState(Date.now());
  const [metrics, setMetrics] = useState<RideMetrics>(EMPTY_METRICS);
  const [readings, setReadings] = useState<SensorReadings>(EMPTY_READINGS);
  const [gpsNote, setGpsNote] = useState(session.gpsEnabled ? 'GPS aktywny' : 'Bez GPS');
  const [working, setWorking] = useState(false);
  const alertedLocally = useRef(new Set(session.alertedEventIds));
  const sampleRef = useRef({ lastAt: 0, powerSum: 0, powerCount: 0, heartRateSum: 0, heartRateCount: 0 });

  useEffect(() => {
    cyclingBle.setWheelCircumference(profile.wheelCircumferenceMm);
    void cyclingBle.reconnect(savedSensors);
    return cyclingBle.subscribe((next) => {
      setReadings(next);
      if (next.updatedAt && next.updatedAt !== sampleRef.current.lastAt) {
        sampleRef.current.lastAt = next.updatedAt;
        if (next.power !== null) {
          sampleRef.current.powerSum += next.power;
          sampleRef.current.powerCount += 1;
        }
        if (next.heartRate !== null) {
          sampleRef.current.heartRateSum += next.heartRate;
          sampleRef.current.heartRateCount += 1;
        }
      }
    });
  }, [profile.wheelCircumferenceMm, savedSensors]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const points = await listLocationPoints(session.id);
      if (mounted) setMetrics(calculateRideMetrics(points));
    };
    void load();
    const timer = setInterval(() => void load(), 4000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [session.id]);

  const elapsedSeconds = elapsedFor(session, now);
  const elapsedMinutes = elapsedSeconds / 60;
  const consumedEventIds = useMemo(() => new Set(session.consumption.map((item) => item.eventId)), [session.consumption]);
  const nextEvent = plan.events.find((event) => !consumedEventIds.has(event.id)) ?? null;

  useEffect(() => {
    if (session.status !== 'recording') return;
    const due = plan.events.find(
      (event) =>
        event.minute <= elapsedMinutes &&
        !consumedEventIds.has(event.id) &&
        !alertedLocally.current.has(event.id),
    );
    if (!due) return;
    alertedLocally.current.add(due.id);
    void announceEvent(due, profile);
    const updated = {
      ...session,
      alertedEventIds: [...new Set([...session.alertedEventIds, due.id])],
    };
    void updateSession(updated);
  }, [consumedEventIds, elapsedMinutes, plan.events, profile, session, updateSession]);

  const consumedCarbs = session.consumption.reduce((sum, item) => sum + item.carbsG, 0);
  const consumedFluid = session.consumption.reduce((sum, item) => sum + item.fluidMl, 0);
  const expectedCarbs = Math.min(plan.targets.totalCarbsG, plan.targets.carbsPerHourG * (elapsedSeconds / 3600));
  const fuelRatio = expectedCarbs > 0 ? consumedCarbs / expectedCarbs : 1;
  const routeProgress = plan.input.distanceKm > 0 ? metrics.distanceM / (plan.input.distanceKm * 1000) : elapsedMinutes / plan.input.durationMin;
  const currentSpeed = readings.speedKph ?? metrics.currentSpeedKph;

  const pause = async () => {
    if (session.status === 'paused') {
      const pauseSeconds = session.pausedAt ? Math.floor((Date.now() - new Date(session.pausedAt).getTime()) / 1000) : 0;
      const resumed: RideSession = {
        ...session,
        status: 'recording',
        pausedAt: null,
        pausedSeconds: session.pausedSeconds + Math.max(0, pauseSeconds),
      };
      await updateSession(resumed);
      const result = await startLocationTracking(session.id);
      setGpsNote(result.message);
      if (profile.notificationsEnabled) {
        const effectiveStart = new Date(new Date(resumed.startedAt).getTime() + resumed.pausedSeconds * 1000);
        void scheduleRideReminders(session.id, effectiveStart, plan.events.filter((event) => !consumedEventIds.has(event.id)));
      }
      return;
    }
    await stopLocationTracking();
    await cancelRideReminders(session.id);
    await updateSession({ ...session, status: 'paused', pausedAt: new Date().toISOString() });
  };

  const confirmFinish = () => {
    Alert.alert('Zakończyć jazdę?', 'Zapiszemy trasę, czas oraz przyjęte jedzenie i płyny.', [
      { text: 'Jeszcze jadę', style: 'cancel' },
      { text: 'Zakończ', style: 'destructive', onPress: () => void finish() },
    ]);
  };

  const finish = async () => {
    try {
      setWorking(true);
      await stopLocationTracking();
      await cancelRideReminders(session.id);
      const points = await listLocationPoints(session.id);
      const finalMetrics = calculateRideMetrics(points);
      const completed: RideSession = {
        ...session,
        endedAt: new Date().toISOString(),
        elapsedSeconds,
        distanceM: finalMetrics.distanceM,
        ascentM: finalMetrics.ascentM,
        averageSpeedKph: finalMetrics.averageSpeedKph,
        averageHeartRate:
          sampleRef.current.heartRateCount > 0
            ? Math.round(sampleRef.current.heartRateSum / sampleRef.current.heartRateCount)
            : null,
        averagePowerW:
          sampleRef.current.powerCount > 0
            ? Math.round(sampleRef.current.powerSum / sampleRef.current.powerCount)
            : null,
      };
      await completeRide(completed);
    } catch (caught) {
      Alert.alert('Nie udało się zakończyć jazdy', caught instanceof Error ? caught.message : 'Spróbuj ponownie.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <Screen>
      <View style={styles.liveHeader}>
        <View>
          <Badge label={session.status === 'paused' ? 'PAUZA' : 'JAZDA TRWA'} tone={session.status === 'paused' ? 'orange' : 'green'} />
          <Text style={styles.liveTitle}>{session.title}</Text>
        </View>
        <Pressable onPress={confirmFinish} style={styles.finishButton}><Ionicons color={colors.danger} name="stop" size={18} /><Text style={styles.finishText}>Meta</Text></Pressable>
      </View>

      <Card tone="dark">
        <Text style={styles.timer}>{formatDuration(elapsedSeconds)}</Text>
        <Text style={styles.timerLabel}>{session.status === 'paused' ? 'TRENING WSTRZYMANY' : 'CZAS JAZDY'}</Text>
        <View style={styles.liveMetricsRow}>
          <View style={styles.liveMetric}><Text style={styles.liveMetricValue}>{(metrics.distanceM / 1000).toFixed(1)}</Text><Text style={styles.liveMetricUnit}>km</Text><Text style={styles.liveMetricLabel}>Dystans</Text></View>
          <View style={styles.liveMetric}><Text style={styles.liveMetricValue}>{currentSpeed.toFixed(1)}</Text><Text style={styles.liveMetricUnit}>km/h</Text><Text style={styles.liveMetricLabel}>Prędkość</Text></View>
          <View style={styles.liveMetric}><Text style={styles.liveMetricValue}>{Math.round(metrics.ascentM)}</Text><Text style={styles.liveMetricUnit}>m</Text><Text style={styles.liveMetricLabel}>W górę</Text></View>
        </View>
        <ProgressBar progress={routeProgress} color={colors.accent} />
        <View style={styles.gpsRow}><Ionicons color={session.gpsEnabled ? '#86D7B6' : '#F6B59B'} name="navigate" size={15} /><Text style={styles.gpsText}>{gpsNote}{metrics.accuracyM ? ` · dokładność ${Math.round(metrics.accuracyM)} m` : ''}</Text></View>
      </Card>

      <View style={styles.sensorGrid}>
        <Card style={styles.sensorCard}><Ionicons color={colors.danger} name="heart" size={20} /><Text style={styles.sensorValue}>{readings.heartRate ?? '—'}</Text><Text style={styles.sensorLabel}>tętno bpm</Text></Card>
        <Card style={styles.sensorCard}><Ionicons color={colors.warning} name="flash" size={20} /><Text style={styles.sensorValue}>{readings.power ?? '—'}</Text><Text style={styles.sensorLabel}>moc W</Text></Card>
        <Card style={styles.sensorCard}><Ionicons color={colors.blue} name="sync" size={20} /><Text style={styles.sensorValue}>{readings.cadence ? Math.round(readings.cadence) : '—'}</Text><Text style={styles.sensorLabel}>kadencja rpm</Text></Card>
      </View>

      {nextEvent ? (
        <Card tone={nextEvent.minute <= elapsedMinutes ? 'orange' : 'green'}>
          <View style={styles.nextTop}>
            <View style={styles.nextIcon}><Ionicons color={nextEvent.type === 'fuel' ? colors.accent : colors.blue} name={nextEvent.type === 'fuel' ? 'nutrition' : 'water'} size={27} /></View>
            <View style={styles.nextText}>
              <Text style={styles.nextEyebrow}>{nextEvent.minute <= elapsedMinutes ? 'TERAZ' : `ZA OK. ${Math.max(1, Math.ceil(nextEvent.minute - elapsedMinutes))} MIN`}</Text>
              <Text style={styles.nextTitle}>{nextEvent.title}</Text>
              <Text style={styles.nextDetail}>{nextEvent.detail}</Text>
            </View>
          </View>
          <View style={styles.eventActions}>
            <Button style={styles.eventAction} label="Zrobione" icon="checkmark" onPress={() => void recordEvent(nextEvent, 'consumed')} />
            <Button style={styles.eventAction} variant="ghost" label="Pomiń" onPress={() => void recordEvent(nextEvent, 'skipped')} />
          </View>
        </Card>
      ) : (
        <Card tone="green"><View style={styles.allDone}><Ionicons color={colors.success} name="checkmark-done-circle" size={28} /><View><Text style={styles.allDoneTitle}>Plan wykonany</Text><Text style={styles.allDoneText}>Wszystkie przypomnienia zostały obsłużone.</Text></View></View></Card>
      )}

      <Card>
        <View style={styles.fuelTop}>
          <SectionTitle title="Realizacja planu" />
          <Badge label={fuelRatio >= 0.8 ? 'W normie' : 'Do nadrobienia'} tone={fuelRatio >= 0.8 ? 'green' : 'orange'} />
        </View>
        <View style={styles.planMetrics}>
          <Metric value={`${consumedCarbs} g`} label={`zjedzone / cel teraz ${Math.round(expectedCarbs)} g`} accent />
          <Metric value={`${consumedFluid} ml`} label="potwierdzone płyny" />
        </View>
        <ProgressBar progress={fuelRatio} color={fuelRatio >= 0.8 ? colors.success : colors.warning} />
      </Card>

      <Button loading={working} variant={session.status === 'paused' ? 'primary' : 'secondary'} icon={session.status === 'paused' ? 'play' : 'pause'} label={session.status === 'paused' ? 'Wznów jazdę' : 'Wstrzymaj jazdę'} onPress={() => void pause()} />
      <Text style={styles.safetyFooter}>Najpierw droga. Telefon obsługuj wyłącznie po zatrzymaniu.</Text>
    </Screen>
  );
}

export function RideScreen({ setTab }: { setTab: (tab: AppTab) => void }) {
  const { activeSession, activePlan } = useApp();
  if (activeSession && activePlan) return <LiveRide session={activeSession} plan={activePlan} />;
  if (activePlan) return <ReadyToRide plan={activePlan} setTab={setTab} />;
  return (
    <Screen>
      <Header eyebrow="TRYB JAZDY" title="Najpierw przygotuj plan" subtitle="Licznik uruchomi się, gdy będzie znał trasę i harmonogram żywienia." />
      <Card><EmptyState icon="bicycle" title="Nie ma jazdy do uruchomienia" description="Zaplanuj trening — zajmie to około minuty." action={<Button label="Przejdź do planowania" onPress={() => setTab('plan')} />} /></Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  readyEyebrow: { color: '#86D7B6', fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  readyTitle: { color: colors.white, fontSize: 24, fontWeight: '800', marginTop: spacing.sm },
  readySubtitle: { color: '#B9CFC7', fontSize: 13, lineHeight: 19, marginTop: 5 },
  readyMetrics: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#28594C', marginTop: spacing.lg, paddingTop: spacing.lg },
  readyMetricValue: { color: colors.white, fontSize: 18, fontWeight: '800' },
  readyMetricLabel: { color: '#AFC7BF', fontSize: 10, marginTop: 3 },
  checklist: { gap: spacing.md, marginTop: spacing.lg },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  checkText: { color: colors.ink, fontSize: 13, lineHeight: 19, flex: 1 },
  safetyTitle: { color: colors.warning, fontSize: 15, fontWeight: '800' },
  safetyText: { color: '#6C4A24', fontSize: 13, lineHeight: 20, marginTop: spacing.sm },
  liveHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  liveTitle: { color: colors.ink, fontSize: 23, fontWeight: '800', marginTop: spacing.sm },
  finishButton: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: colors.dangerSoft, borderRadius: radius.md },
  finishText: { color: colors.danger, fontWeight: '800', fontSize: 13 },
  timer: { color: colors.white, fontSize: 48, fontWeight: '800', letterSpacing: 1, textAlign: 'center' },
  timerLabel: { color: '#86D7B6', fontSize: 10, fontWeight: '900', letterSpacing: 1.4, textAlign: 'center', marginTop: 2 },
  liveMetricsRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#28594C', marginTop: spacing.lg, paddingVertical: spacing.lg },
  liveMetric: { flex: 1, alignItems: 'center', borderRightWidth: 1, borderRightColor: '#28594C' },
  liveMetricValue: { color: colors.white, fontSize: 23, fontWeight: '800' },
  liveMetricUnit: { color: '#AFC7BF', fontSize: 10, marginTop: 1 },
  liveMetricLabel: { color: '#AFC7BF', fontSize: 10, marginTop: 5 },
  gpsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing.md },
  gpsText: { color: '#AFC7BF', fontSize: 10, flexShrink: 1 },
  sensorGrid: { flexDirection: 'row', gap: spacing.sm },
  sensorCard: { flex: 1, padding: spacing.md, alignItems: 'center' },
  sensorValue: { color: colors.ink, fontSize: 22, fontWeight: '800', marginTop: 5 },
  sensorLabel: { color: colors.muted, fontSize: 10, marginTop: 2 },
  nextTop: { flexDirection: 'row', gap: spacing.md },
  nextIcon: { width: 52, height: 52, borderRadius: 17, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  nextText: { flex: 1 },
  nextEyebrow: { color: colors.accent, fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  nextTitle: { color: colors.ink, fontSize: 19, fontWeight: '800', marginTop: 4 },
  nextDetail: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  eventActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  eventAction: { flex: 1 },
  allDone: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  allDoneTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  allDoneText: { color: colors.muted, fontSize: 12, marginTop: 3 },
  fuelTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planMetrics: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.lg },
  safetyFooter: { color: colors.muted, fontSize: 11, textAlign: 'center', lineHeight: 17 },
});
