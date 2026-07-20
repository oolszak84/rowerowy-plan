import * as DocumentPicker from 'expo-document-picker';
import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { PlanSummary } from '../components/PlanSummary';
import { Badge, Button, Card, ChoiceRow, Field, Header, Screen, SectionTitle } from '../components/ui';
import { useApp } from '../context/AppContext';
import { demoRideInput } from '../data/demo';
import { parseGpx } from '../services/gpx';
import { colors, spacing } from '../theme';
import { AppTab, GpxSummary, Intensity, RidePlan } from '../types';
import { parsePolishNumber } from '../utils/format';

interface FormState {
  title: string;
  distanceKm: string;
  durationHours: string;
  durationMinutes: string;
  elevationM: string;
  averagePowerW: string;
  temperatureC: string;
  intensity: Intensity;
  day: 'today' | 'tomorrow';
  time: string;
}

function initialForm(): FormState {
  const ride = demoRideInput();
  return {
    title: ride.title,
    distanceKm: String(ride.distanceKm),
    durationHours: '3',
    durationMinutes: '30',
    elevationM: String(ride.elevationM),
    averagePowerW: String(ride.averagePowerW ?? ''),
    temperatureC: String(ride.temperatureC),
    intensity: ride.intensity,
    day: 'tomorrow',
    time: '08:00',
  };
}

export function PlanScreen({ setTab }: { setTab: (tab: AppTab) => void }) {
  const { createPlan, activePlan } = useApp();
  const [form, setForm] = useState<FormState>(initialForm);
  const [viewedPlan, setViewedPlan] = useState<RidePlan | null>(activePlan);
  const [editing, setEditing] = useState(!activePlan);
  const [gpx, setGpx] = useState<GpxSummary | null>(null);
  const [saving, setSaving] = useState(false);

  const durationMin = useMemo(
    () => parsePolishNumber(form.durationHours) * 60 + parsePolishNumber(form.durationMinutes),
    [form.durationHours, form.durationMinutes],
  );

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const importGpx = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/gpx+xml', 'application/xml', 'text/xml', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const xml = await (await fetch(asset.uri)).text();
      const summary = parseGpx(xml, asset.name.replace(/\.gpx$/i, ''));
      setGpx(summary);
      update('distanceKm', String(summary.distanceKm));
      update('elevationM', String(summary.elevationGainM));
      if (form.title === 'Niedzielna szosa') update('title', summary.name);
    } catch (caught) {
      Alert.alert('Nie udało się wczytać GPX', caught instanceof Error ? caught.message : 'Sprawdź plik i spróbuj ponownie.');
    }
  };

  const generate = async () => {
    const distanceKm = parsePolishNumber(form.distanceKm);
    const elevationM = parsePolishNumber(form.elevationM);
    const temperatureC = parsePolishNumber(form.temperatureC);
    const averagePower = form.averagePowerW.trim() ? parsePolishNumber(form.averagePowerW) : null;
    if (!form.title.trim()) return Alert.alert('Brakuje nazwy', 'Nadaj tej jeździe krótką nazwę.');
    if (distanceKm < 1 || distanceKm > 1000) return Alert.alert('Sprawdź dystans', 'Wpisz dystans od 1 do 1000 km.');
    if (durationMin < 20 || durationMin > 1440) return Alert.alert('Sprawdź czas', 'Czas jazdy powinien wynosić od 20 minut do 24 godzin.');
    if (temperatureC < -20 || temperatureC > 50) return Alert.alert('Sprawdź temperaturę', 'Wpisz temperaturę od -20 do 50°C.');
    if (averagePower !== null && (averagePower < 30 || averagePower > 700)) return Alert.alert('Sprawdź moc', 'Średnia moc powinna mieścić się między 30 a 700 W.');

    const [hours, minutes] = form.time.split(':').map(Number);
    if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
      return Alert.alert('Sprawdź godzinę', 'Wpisz godzinę w formacie 08:30.');
    }
    const startAt = new Date();
    if (form.day === 'tomorrow') startAt.setDate(startAt.getDate() + 1);
    startAt.setHours(hours, minutes, 0, 0);
    if (startAt.getTime() < Date.now()) startAt.setDate(startAt.getDate() + 1);

    try {
      setSaving(true);
      const plan = await createPlan({
        title: form.title.trim(),
        distanceKm,
        durationMin,
        elevationM: Math.max(0, elevationM),
        averagePowerW: averagePower,
        temperatureC,
        intensity: form.intensity,
        startAt: startAt.toISOString(),
        routeName: gpx?.name,
      });
      setViewedPlan(plan);
      setEditing(false);
    } catch (caught) {
      Alert.alert('Nie udało się zapisać planu', caught instanceof Error ? caught.message : 'Spróbuj ponownie.');
    } finally {
      setSaving(false);
    }
  };

  if (!editing && viewedPlan) {
    return (
      <Screen>
        <Header
          eyebrow="PLAN GOTOWY"
          title="Jedź według konkretów"
          subtitle="Plan został zapisany i będzie dostępny także bez internetu."
          action={<Button compact variant="ghost" label="Nowy" icon="add" onPress={() => setEditing(true)} />}
        />
        <PlanSummary plan={viewedPlan} onRide={() => setTab('ride')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header eyebrow="NOWA JAZDA" title="Zaplanuj trasę" subtitle="Wystarczy kilka informacji. Resztę policzymy za Ciebie." />

      <Card tone="green">
        <View style={styles.gpxTop}>
          <View style={styles.gpxText}>
            <Text style={styles.gpxTitle}>Masz trasę GPX?</Text>
            <Text style={styles.gpxDescription}>Wczytamy dystans i przewyższenie z pliku.</Text>
          </View>
          <Button compact variant="secondary" label="Wczytaj" icon="folder-open" onPress={() => void importGpx()} />
        </View>
        {gpx ? (
          <View style={styles.gpxResult}>
            <Badge label={`${gpx.points} punktów`} tone="blue" />
            <Text style={styles.gpxResultText}>{gpx.name} · {gpx.distanceKm} km · {gpx.elevationGainM} m w górę</Text>
          </View>
        ) : null}
      </Card>

      <View style={styles.formSection}>
        <SectionTitle title="Podstawowe informacje" />
        <Field label="Nazwa jazdy" value={form.title} onChangeText={(value) => update('title', value)} placeholder="np. Niedzielna szosa" />
        <View style={styles.twoColumns}>
          <View style={styles.column}><Field label="Dystans" value={form.distanceKm} onChangeText={(value) => update('distanceKm', value)} keyboardType="decimal-pad" suffix="km" /></View>
          <View style={styles.column}><Field label="Przewyższenie" value={form.elevationM} onChangeText={(value) => update('elevationM', value)} keyboardType="number-pad" suffix="m" /></View>
        </View>
        <Text style={styles.fieldGroupLabel}>Przewidywany czas jazdy</Text>
        <View style={styles.twoColumns}>
          <View style={styles.column}><Field label="Godziny" value={form.durationHours} onChangeText={(value) => update('durationHours', value)} keyboardType="number-pad" suffix="godz." /></View>
          <View style={styles.column}><Field label="Minuty" value={form.durationMinutes} onChangeText={(value) => update('durationMinutes', value)} keyboardType="number-pad" suffix="min" /></View>
        </View>
      </View>

      <View style={styles.formSection}>
        <SectionTitle title="Wysiłek i warunki" />
        <Text style={styles.fieldGroupLabel}>Intensywność</Text>
        <ChoiceRow
          value={form.intensity}
          options={[{ value: 'easy', label: 'Spokojnie' }, { value: 'tempo', label: 'Tempo' }, { value: 'hard', label: 'Mocno' }]}
          onChange={(value) => update('intensity', value)}
        />
        <View style={styles.twoColumns}>
          <View style={styles.column}><Field label="Średnia moc" value={form.averagePowerW} onChangeText={(value) => update('averagePowerW', value)} keyboardType="number-pad" suffix="W" hint="Opcjonalnie" /></View>
          <View style={styles.column}><Field label="Temperatura" value={form.temperatureC} onChangeText={(value) => update('temperatureC', value)} keyboardType="decimal-pad" suffix="°C" /></View>
        </View>
      </View>

      <View style={styles.formSection}>
        <SectionTitle title="Start" />
        <ChoiceRow
          value={form.day}
          options={[{ value: 'today', label: 'Dzisiaj' }, { value: 'tomorrow', label: 'Jutro' }]}
          onChange={(value) => update('day', value)}
        />
        <Field label="Godzina" value={form.time} onChangeText={(value) => update('time', value)} keyboardType="numbers-and-punctuation" placeholder="08:00" hint="Format: godzina:minuty" />
      </View>

      <Card tone="orange">
        <Text style={styles.previewTitle}>Szybki podgląd</Text>
        <Text style={styles.previewText}>{form.distanceKm || '0'} km w około {Math.floor(durationMin / 60)} godz. {durationMin % 60} min · intensywność: {form.intensity === 'easy' ? 'spokojna' : form.intensity === 'tempo' ? 'tempo' : 'mocna'}</Text>
      </Card>

      <Button loading={saving} label="Policz i zapisz plan" icon="sparkles" onPress={() => void generate()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gpxTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  gpxText: { flex: 1 },
  gpxTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  gpxDescription: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  gpxResult: { borderTopWidth: 1, borderTopColor: '#C2E3D3', marginTop: spacing.lg, paddingTop: spacing.md, gap: spacing.sm },
  gpxResultText: { color: colors.primaryDark, fontSize: 13, fontWeight: '700' },
  formSection: { gap: spacing.md },
  twoColumns: { flexDirection: 'row', gap: spacing.md },
  column: { flex: 1 },
  fieldGroupLabel: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  previewTitle: { color: colors.warning, fontSize: 12, fontWeight: '900', textTransform: 'uppercase' },
  previewText: { color: colors.ink, fontSize: 14, lineHeight: 21, fontWeight: '600', marginTop: spacing.sm },
});
