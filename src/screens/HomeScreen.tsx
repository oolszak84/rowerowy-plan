import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PlanSummary } from '../components/PlanSummary';
import { Badge, Button, Card, Header, InfoRow, Metric, Screen, SectionTitle } from '../components/ui';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';
import { AppTab } from '../types';
import { formatShortDate, minutesLabel } from '../utils/format';

export function HomeScreen({ setTab }: { setTab: (tab: AppTab) => void }) {
  const { profile, activePlan, activeSession, sessions, products } = useApp();
  const lastRide = sessions.find((session) => session.status === 'completed');
  const lowStock = products.filter((product) => product.stock <= 1).length;

  return (
    <Screen>
      <Header
        eyebrow="ROWEROWY PLAN"
        title={`Cześć, ${profile.name || 'kolarzu'}!`}
        subtitle={activeSession ? 'Trening jest w toku — możesz bezpiecznie do niego wrócić.' : 'Zaplanuj paliwo, a podczas jazdy pilnujemy reszty.'}
        action={
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(profile.name || 'K').slice(0, 1).toUpperCase()}</Text>
          </View>
        }
      />

      {activeSession ? (
        <Card tone="orange">
          <View style={styles.activeTop}>
            <View style={styles.activeIcon}>
              <Ionicons color={colors.accent} name="radio" size={24} />
            </View>
            <View style={styles.activeText}>
              <Badge label="JAZDA TRWA" tone="orange" />
              <Text style={styles.activeTitle}>{activeSession.title}</Text>
            </View>
          </View>
          <Button label="Wróć do licznika" icon="arrow-forward" onPress={() => setTab('ride')} />
        </Card>
      ) : activePlan ? (
        <>
          <SectionTitle title="Najbliższa jazda" action={<Badge label="Plan gotowy" />} />
          <PlanSummary plan={activePlan} compact onRide={() => setTab('ride')} />
        </>
      ) : (
        <Card tone="green">
          <View style={styles.heroIcon}>
            <Ionicons color={colors.primary} name="map" size={28} />
          </View>
          <Text style={styles.heroTitle}>Zacznij od planu jazdy</Text>
          <Text style={styles.heroText}>Podaj dystans, czas i pogodę. Dostaniesz konkretny plan jedzenia i picia.</Text>
          <Button label="Zaplanuj pierwszą jazdę" icon="add" onPress={() => setTab('plan')} />
        </Card>
      )}

      <View style={styles.quickGrid}>
        <Pressable onPress={() => setTab('plan')} style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}>
          <View style={[styles.quickIcon, { backgroundColor: colors.primarySoft }]}>
            <Ionicons color={colors.primary} name="calendar" size={22} />
          </View>
          <Text style={styles.quickTitle}>Nowy plan</Text>
          <Text style={styles.quickText}>Trasa i żywienie</Text>
        </Pressable>
        <Pressable onPress={() => setTab('products')} style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}>
          <View style={[styles.quickIcon, { backgroundColor: colors.accentSoft }]}>
            <Ionicons color={colors.accent} name="nutrition" size={22} />
          </View>
          <Text style={styles.quickTitle}>Moje zapasy</Text>
          <Text style={styles.quickText}>{lowStock > 0 ? `${lowStock} do uzupełnienia` : 'Wszystko gotowe'}</Text>
        </Pressable>
      </View>

      <Card>
        <SectionTitle title="Twój punkt wyjścia" />
        <View style={styles.metrics}>
          <Metric value={`${profile.weightKg} kg`} label="masa ciała" />
          <Metric value={profile.ftpW ? `${profile.ftpW} W` : '—'} label="FTP" accent />
          <Metric value={`${profile.carbToleranceGPerHour} g/h`} label="tolerancja CHO" />
        </View>
        <Pressable onPress={() => setTab('more')}>
          <InfoRow icon="options" title="Doprecyzuj profil" detail="Lepsze dane dają trafniejszy plan" right={<Ionicons color={colors.muted} name="chevron-forward" size={20} />} />
        </Pressable>
      </Card>

      <SectionTitle title="Ostatnia jazda" />
      {lastRide ? (
        <Card>
          <View style={styles.lastTop}>
            <View>
              <Text style={styles.lastTitle}>{lastRide.title}</Text>
              <Text style={styles.lastDate}>{formatShortDate(lastRide.startedAt)}</Text>
            </View>
            <Badge label="Zakończona" tone="gray" />
          </View>
          <View style={styles.metrics}>
            <Metric value={`${(lastRide.distanceM / 1000).toFixed(1)} km`} label="dystans" />
            <Metric value={minutesLabel(Math.round(lastRide.elapsedSeconds / 60))} label="czas" />
            <Metric value={`${lastRide.consumption.filter((log) => log.status === 'consumed').length}`} label="przyjęte porcje" />
          </View>
        </Card>
      ) : (
        <Card>
          <InfoRow icon="flag" title="Jeszcze bez ukończonych jazd" detail="Pierwsze podsumowanie pojawi się po zakończeniu treningu." />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 46, height: 46, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 19, fontWeight: '900' },
  activeTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  activeIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  activeText: { flex: 1, gap: spacing.sm },
  activeTitle: { color: colors.ink, fontSize: 19, fontWeight: '800' },
  heroIcon: { width: 56, height: 56, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  heroTitle: { color: colors.ink, fontSize: 22, fontWeight: '800', marginBottom: spacing.sm },
  heroText: { color: colors.muted, fontSize: 14, lineHeight: 21, marginBottom: spacing.lg },
  quickGrid: { flexDirection: 'row', gap: spacing.md },
  quickCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: spacing.lg, minHeight: 145 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.985 }] },
  quickIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  quickTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  quickText: { color: colors.muted, fontSize: 11, marginTop: 4 },
  metrics: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  lastTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  lastTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  lastDate: { color: colors.muted, fontSize: 12, marginTop: 4 },
});
