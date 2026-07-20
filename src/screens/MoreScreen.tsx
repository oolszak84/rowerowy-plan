import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Badge, Button, Card, EmptyState, Field, Header, InfoRow, Metric, Screen, SectionTitle } from '../components/ui';
import { useApp } from '../context/AppContext';
import { cyclingBle } from '../services/ble';
import { exportAnonymousReport } from '../services/exportData';
import { colors, radius, spacing } from '../theme';
import { DiscoveredSensor, Profile, SavedSensor } from '../types';
import { formatShortDate, minutesLabel, parsePolishNumber } from '../utils/format';

type MoreSection = 'profile' | 'sensors' | 'history';

interface ProfileForm {
  name: string;
  weightKg: string;
  ftpW: string;
  maxHeartRate: string;
  carbTolerance: string;
  sweatRate: string;
  sweatSodium: string;
  wheelCircumference: string;
  speechEnabled: boolean;
  notificationsEnabled: boolean;
  adultHealthyUserConfirmed: boolean;
}

function profileToForm(profile: Profile): ProfileForm {
  return {
    name: profile.name,
    weightKg: String(profile.weightKg),
    ftpW: profile.ftpW === null ? '' : String(profile.ftpW),
    maxHeartRate: profile.maxHeartRate === null ? '' : String(profile.maxHeartRate),
    carbTolerance: String(profile.carbToleranceGPerHour),
    sweatRate: profile.sweatRateMlPerHour === null ? '' : String(profile.sweatRateMlPerHour),
    sweatSodium: profile.sweatSodiumMgPerLiter === null ? '' : String(profile.sweatSodiumMgPerLiter),
    wheelCircumference: String(profile.wheelCircumferenceMm),
    speechEnabled: profile.speechEnabled,
    notificationsEnabled: profile.notificationsEnabled,
    adultHealthyUserConfirmed: profile.adultHealthyUserConfirmed,
  };
}

export function MoreScreen() {
  const {
    profile,
    products,
    plans,
    sessions,
    savedSensors,
    updateProfile,
    updateSavedSensors,
    resetAll,
  } = useApp();
  const [section, setSection] = useState<MoreSection>('profile');
  const [form, setForm] = useState(() => profileToForm(profile));
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredSensor[]>([]);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const stopScan = useRef<(() => void) | null>(null);

  useEffect(() => {
    setForm(profileToForm(profile));
  }, [profile]);

  useEffect(() => () => stopScan.current?.(), []);

  const completedSessions = useMemo(() => sessions.filter((session) => session.status === 'completed'), [sessions]);

  const saveProfile = async () => {
    const weightKg = parsePolishNumber(form.weightKg);
    const ftpW = form.ftpW.trim() ? parsePolishNumber(form.ftpW) : null;
    const maxHeartRate = form.maxHeartRate.trim() ? parsePolishNumber(form.maxHeartRate) : null;
    const carbTolerance = parsePolishNumber(form.carbTolerance);
    const sweatRate = form.sweatRate.trim() ? parsePolishNumber(form.sweatRate) : null;
    const sweatSodium = form.sweatSodium.trim() ? parsePolishNumber(form.sweatSodium) : null;
    const wheel = parsePolishNumber(form.wheelCircumference);
    if (weightKg < 35 || weightKg > 250) return Alert.alert('Sprawdź masę ciała', 'Wpisz wartość od 35 do 250 kg.');
    if (ftpW !== null && (ftpW < 50 || ftpW > 700)) return Alert.alert('Sprawdź FTP', 'Wpisz wartość od 50 do 700 W albo zostaw pole puste.');
    if (carbTolerance < 20 || carbTolerance > 90) return Alert.alert('Sprawdź tolerancję', 'Wpisz od 20 do 90 g węglowodanów na godzinę.');
    if (sweatRate !== null && (sweatRate < 200 || sweatRate > 1500)) return Alert.alert('Sprawdź potliwość', 'Wpisz od 200 do 1500 ml/h albo zostaw pole puste.');
    if (wheel < 1000 || wheel > 3000) return Alert.alert('Sprawdź obwód koła', 'Wpisz wartość od 1000 do 3000 mm.');

    try {
      setSaving(true);
      await updateProfile({
        ...profile,
        name: form.name.trim() || 'Kolarzu',
        weightKg,
        ftpW,
        maxHeartRate,
        carbToleranceGPerHour: carbTolerance,
        sweatRateMlPerHour: sweatRate,
        sweatSodiumMgPerLiter: sweatSodium,
        wheelCircumferenceMm: wheel,
        speechEnabled: form.speechEnabled,
        notificationsEnabled: form.notificationsEnabled,
        adultHealthyUserConfirmed: form.adultHealthyUserConfirmed,
      });
      Alert.alert('Zapisano', 'Kolejne plany użyją nowych ustawień.');
    } catch (caught) {
      Alert.alert('Nie udało się zapisać profilu', caught instanceof Error ? caught.message : 'Spróbuj ponownie.');
    } finally {
      setSaving(false);
    }
  };

  const startScan = async () => {
    try {
      stopScan.current?.();
      setDiscovered([]);
      setScanning(true);
      stopScan.current = await cyclingBle.scan(
        (devices) => setDiscovered(devices),
        (message) => {
          setScanning(false);
          Alert.alert('Bluetooth', message);
        },
      );
      setTimeout(() => setScanning(false), 15_200);
    } catch (caught) {
      setScanning(false);
      Alert.alert('Nie można rozpocząć wyszukiwania', caught instanceof Error ? caught.message : 'Sprawdź Bluetooth.');
    }
  };

  const connect = async (device: DiscoveredSensor) => {
    try {
      setConnectingId(device.id);
      stopScan.current?.();
      setScanning(false);
      const sensor = await cyclingBle.connect(device.id);
      const next = [...savedSensors.filter((item) => item.id !== sensor.id), sensor];
      await updateSavedSensors(next);
      Alert.alert('Czujnik połączony', `${sensor.name}: ${sensor.kinds.map(kindLabel).join(', ')}.`);
    } catch (caught) {
      Alert.alert('Nie udało się połączyć', caught instanceof Error ? caught.message : 'Zbliż czujnik i spróbuj ponownie.');
    } finally {
      setConnectingId(null);
    }
  };

  const forgetSensor = (sensor: SavedSensor) => {
    Alert.alert('Zapomnieć czujnik?', sensor.name, [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Zapomnij',
        style: 'destructive',
        onPress: () => {
          void cyclingBle.disconnect(sensor.id);
          void updateSavedSensors(savedSensors.filter((item) => item.id !== sensor.id));
        },
      },
    ]);
  };

  const exportReport = async () => {
    try {
      await exportAnonymousReport({ profile, products, plans, sessions });
    } catch (caught) {
      Alert.alert('Nie udało się przygotować raportu', caught instanceof Error ? caught.message : 'Spróbuj ponownie.');
    }
  };

  const reset = () => {
    Alert.alert('Przywrócić dane demonstracyjne?', 'Usuniemy zapisane plany, treningi, produkty i ustawienia z tego telefonu.', [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Przywróć', style: 'destructive', onPress: () => void resetAll() },
    ]);
  };

  return (
    <Screen>
      <Header eyebrow="USTAWIENIA I HISTORIA" title="Twoje centrum" subtitle="Profil, czujniki i zakończone treningi w jednym miejscu." />

      <View style={styles.segmented}>
        {([
          ['profile', 'Profil', 'person'],
          ['sensors', 'Czujniki', 'bluetooth'],
          ['history', 'Historia', 'time'],
        ] as Array<[MoreSection, string, keyof typeof Ionicons.glyphMap]>).map(([value, label, icon]) => (
          <Pressable key={value} onPress={() => setSection(value)} style={[styles.segment, section === value && styles.segmentActive]}>
            <Ionicons color={section === value ? colors.white : colors.muted} name={icon} size={17} />
            <Text style={[styles.segmentText, section === value && styles.segmentTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {section === 'profile' ? (
        <View style={styles.stack}>
          <Card tone="green">
            <Text style={styles.profileIntroTitle}>Dobre dane = lepszy plan</Text>
            <Text style={styles.profileIntroText}>Nie musisz znać wszystkiego. Puste pola zostaną ostrożnie oszacowane.</Text>
          </Card>
          <Field label="Imię lub pseudonim" value={form.name} onChangeText={(value) => setForm({ ...form, name: value })} />
          <View style={styles.twoColumns}>
            <View style={styles.column}><Field label="Masa ciała" value={form.weightKg} onChangeText={(value) => setForm({ ...form, weightKg: value })} keyboardType="decimal-pad" suffix="kg" /></View>
            <View style={styles.column}><Field label="FTP" value={form.ftpW} onChangeText={(value) => setForm({ ...form, ftpW: value })} keyboardType="number-pad" suffix="W" hint="Opcjonalnie" /></View>
          </View>
          <View style={styles.twoColumns}>
            <View style={styles.column}><Field label="Tętno maks." value={form.maxHeartRate} onChangeText={(value) => setForm({ ...form, maxHeartRate: value })} keyboardType="number-pad" suffix="bpm" hint="Opcjonalnie" /></View>
            <View style={styles.column}><Field label="Tolerancja CHO" value={form.carbTolerance} onChangeText={(value) => setForm({ ...form, carbTolerance: value })} keyboardType="number-pad" suffix="g/h" /></View>
          </View>
          <Card>
            <SectionTitle title="Nawodnienie" />
            <Text style={styles.cardHint}>Zostaw puste, jeśli nie robiłeś testu potliwości.</Text>
            <View style={styles.twoColumnsWithTop}>
              <View style={styles.column}><Field label="Tempo pocenia" value={form.sweatRate} onChangeText={(value) => setForm({ ...form, sweatRate: value })} keyboardType="number-pad" suffix="ml/h" /></View>
              <View style={styles.column}><Field label="Sód w pocie" value={form.sweatSodium} onChangeText={(value) => setForm({ ...form, sweatSodium: value })} keyboardType="number-pad" suffix="mg/l" /></View>
            </View>
          </Card>
          <Field label="Obwód koła" value={form.wheelCircumference} onChangeText={(value) => setForm({ ...form, wheelCircumference: value })} keyboardType="number-pad" suffix="mm" hint="Dla opony szosowej 700×25C zwykle około 2105 mm." />
          <Card>
            <SettingSwitch icon="volume-high" title="Komunikaty głosowe" detail="Czyta przypomnienia o jedzeniu i piciu." value={form.speechEnabled} onChange={(value) => setForm({ ...form, speechEnabled: value })} />
            <View style={styles.divider} />
            <SettingSwitch icon="notifications" title="Powiadomienia" detail="Działają także przy zgaszonym ekranie." value={form.notificationsEnabled} onChange={(value) => setForm({ ...form, notificationsEnabled: value })} />
            <View style={styles.divider} />
            <SettingSwitch icon="shield-checkmark" title="Zdrowa osoba pełnoletnia" detail="Zalecenia nie zastępują opieki medycznej." value={form.adultHealthyUserConfirmed} onChange={(value) => setForm({ ...form, adultHealthyUserConfirmed: value })} />
          </Card>
          <Button loading={saving} label="Zapisz profil" icon="save" onPress={() => void saveProfile()} />
          <Button variant="ghost" label="Przywróć dane demonstracyjne" onPress={reset} />
        </View>
      ) : null}

      {section === 'sensors' ? (
        <View style={styles.stack}>
          <Card tone="green">
            <View style={styles.bluetoothHero}><View style={styles.bluetoothIcon}><Ionicons color={colors.primary} name="bluetooth" size={27} /></View><View style={styles.bluetoothText}><Text style={styles.profileIntroTitle}>Czujniki Bluetooth</Text><Text style={styles.profileIntroText}>Pulsometr, miernik mocy oraz czujnik prędkości i kadencji.</Text></View></View>
          </Card>
          <SectionTitle title="Zapamiętane czujniki" />
          {savedSensors.length === 0 ? (
            <Card><EmptyState icon="bluetooth" title="Brak czujników" description="Obudź czujnik, kręcąc korbą lub zakładając pulsometr, a potem rozpocznij wyszukiwanie." /></Card>
          ) : savedSensors.map((sensor) => (
            <Card key={sensor.id}>
              <InfoRow icon="radio" title={sensor.name} detail={sensor.kinds.map(kindLabel).join(' · ')} right={<Badge label={cyclingBle.isConnected(sensor.id) ? 'Połączony' : 'Zapamiętany'} tone={cyclingBle.isConnected(sensor.id) ? 'green' : 'gray'} />} />
              <Button compact variant="ghost" label="Zapomnij" onPress={() => forgetSensor(sensor)} />
            </Card>
          ))}
          <Button loading={scanning} icon="search" label={scanning ? 'Szukam przez 15 sekund…' : 'Znajdź czujnik'} onPress={() => void startScan()} />
          {discovered.length > 0 ? (
            <View style={styles.stackSmall}>
              <SectionTitle title="Znalezione w pobliżu" />
              {discovered.map((device) => (
                <Card key={device.id}>
                  <InfoRow icon="bluetooth" title={device.name} detail={device.rssi ? `Siła sygnału: ${device.rssi} dBm` : 'Czujnik rowerowy'} right={<Button compact loading={connectingId === device.id} label="Połącz" onPress={() => void connect(device)} />} />
                </Card>
              ))}
            </View>
          ) : scanning ? <Text style={styles.scanHint}>Obudź czujnik i trzymaj telefon blisko niego.</Text> : null}
          <Card tone="orange"><Text style={styles.safetyTitle}>Obsługiwane standardy</Text><Text style={styles.safetyText}>Heart Rate, Cycling Power oraz Cycling Speed and Cadence. Czujniki ANT+ nie łączą się przez Bluetooth.</Text></Card>
        </View>
      ) : null}

      {section === 'history' ? (
        <View style={styles.stack}>
          <View style={styles.historyStats}>
            <Metric value={`${completedSessions.length}`} label="ukończone jazdy" accent />
            <Metric value={`${(completedSessions.reduce((sum, item) => sum + item.distanceM, 0) / 1000).toFixed(0)} km`} label="łączny dystans" />
            <Metric value={minutesLabel(Math.round(completedSessions.reduce((sum, item) => sum + item.elapsedSeconds, 0) / 60))} label="łączny czas" />
          </View>
          <Button variant="secondary" icon="share" label="Udostępnij anonimowy raport" onPress={() => void exportReport()} />
          <Text style={styles.exportHint}>Raport nie zawiera imienia, punktów GPS ani identyfikatorów czujników.</Text>
          {completedSessions.length === 0 ? (
            <Card><EmptyState icon="flag" title="Historia jest pusta" description="Ukończ pierwszą jazdę, a zobaczysz tu dystans, czas i realizację żywienia." /></Card>
          ) : completedSessions.map((session) => {
            const consumed = session.consumption.filter((item) => item.status === 'consumed');
            const carbs = consumed.reduce((sum, item) => sum + item.carbsG, 0);
            const fluid = consumed.reduce((sum, item) => sum + item.fluidMl, 0);
            return (
              <Card key={session.id}>
                <View style={styles.historyTop}><View><Text style={styles.historyTitle}>{session.title}</Text><Text style={styles.historyDate}>{formatShortDate(session.startedAt)}</Text></View><Badge label="Zakończona" tone="gray" /></View>
                <View style={styles.historyMetrics}>
                  <Metric value={`${(session.distanceM / 1000).toFixed(1)} km`} label="dystans" />
                  <Metric value={minutesLabel(Math.round(session.elapsedSeconds / 60))} label="czas" />
                  <Metric value={`${Math.round(session.ascentM)} m`} label="w górę" />
                </View>
                <View style={styles.nutritionSummary}><Ionicons color={colors.accent} name="nutrition" size={18} /><Text style={styles.nutritionText}>{carbs} g CHO · {fluid} ml płynów · {consumed.length} potwierdzeń</Text></View>
              </Card>
            );
          })}
          <Card><InfoRow icon="information-circle" title="Rowerowy Plan 1.0" detail="Dane pozostają na tym urządzeniu. Zalecenia są szacunkowe i nie są poradą medyczną." /></Card>
        </View>
      ) : null}
    </Screen>
  );
}

function kindLabel(kind: SavedSensor['kinds'][number]): string {
  if (kind === 'heartRate') return 'tętno';
  if (kind === 'power') return 'moc';
  if (kind === 'cadence') return 'kadencja';
  return 'prędkość';
}

function SettingSwitch({ icon, title, detail, value, onChange }: { icon: keyof typeof Ionicons.glyphMap; title: string; detail: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingIcon}><Ionicons color={colors.primary} name={icon} size={20} /></View>
      <View style={styles.settingText}><Text style={styles.settingTitle}>{title}</Text><Text style={styles.settingDetail}>{detail}</Text></View>
      <Switch value={value} onValueChange={onChange} trackColor={{ false: colors.line, true: '#8BCAB0' }} thumbColor={value ? colors.primary : '#FFFFFF'} />
    </View>
  );
}

const styles = StyleSheet.create({
  segmented: { flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: radius.sm },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  segmentTextActive: { color: colors.white },
  stack: { gap: spacing.lg },
  stackSmall: { gap: spacing.md },
  profileIntroTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  profileIntroText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  twoColumns: { flexDirection: 'row', gap: spacing.md },
  twoColumnsWithTop: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  column: { flex: 1 },
  cardHint: { color: colors.muted, fontSize: 12, marginTop: spacing.sm },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  settingIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  settingText: { flex: 1 },
  settingTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  settingDetail: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: spacing.sm },
  bluetoothHero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bluetoothIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  bluetoothText: { flex: 1 },
  scanHint: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  safetyTitle: { color: colors.warning, fontSize: 14, fontWeight: '800' },
  safetyText: { color: '#6C4A24', fontSize: 12, lineHeight: 18, marginTop: spacing.sm },
  historyStats: { flexDirection: 'row', gap: spacing.sm },
  exportHint: { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: -spacing.sm },
  historyTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  historyTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  historyDate: { color: colors.muted, fontSize: 11, marginTop: 4 },
  historyMetrics: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  nutritionSummary: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.md, marginTop: spacing.lg },
  nutritionText: { color: colors.muted, fontSize: 12, flex: 1 },
});
