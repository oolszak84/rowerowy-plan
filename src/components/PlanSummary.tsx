import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { RidePlan } from '../types';
import { formatShortDate, minutesLabel } from '../utils/format';
import { Badge, Button, Card, Metric, ProgressBar, SectionTitle } from './ui';

export function PlanSummary({
  plan,
  onRide,
  compact = false,
}: {
  plan: RidePlan;
  onRide?: () => void;
  compact?: boolean;
}) {
  const targets = plan.targets;
  const confidenceLabel = targets.confidence === 'high' ? 'wysoka' : targets.confidence === 'medium' ? 'średnia' : 'wstępna';
  return (
    <View style={styles.stack}>
      <Card tone="dark">
        <View style={styles.planTop}>
          <View style={styles.planTitleWrap}>
            <Text style={styles.planEyebrow}>GOTOWY PLAN</Text>
            <Text style={styles.planTitle}>{plan.input.title}</Text>
            <Text style={styles.planSubtitle}>
              {formatShortDate(plan.input.startAt)} · {plan.input.distanceKm} km · {minutesLabel(plan.input.durationMin)}
            </Text>
          </View>
          <View style={styles.bikeIcon}>
            <Ionicons color={colors.white} name="bicycle" size={27} />
          </View>
        </View>
        <View style={styles.darkDivider} />
        <View style={styles.darkStats}>
          <View>
            <Text style={styles.darkValue}>{targets.carbsPerHourG} g</Text>
            <Text style={styles.darkLabel}>węglowodanów / h</Text>
          </View>
          <View>
            <Text style={styles.darkValue}>{targets.fluidPerHourMl} ml</Text>
            <Text style={styles.darkLabel}>płynów / h</Text>
          </View>
          <View>
            <Text style={styles.darkValue}>{targets.sodiumPerHourMg} mg</Text>
            <Text style={styles.darkLabel}>sodu / h</Text>
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.rowBetween}>
          <SectionTitle title="Cała jazda" />
          <Badge label={`Pewność: ${confidenceLabel}`} tone={targets.confidence === 'low' ? 'orange' : 'green'} />
        </View>
        <View style={styles.metrics}>
          <Metric value={`${targets.totalCarbsG} g`} label="węglowodany" accent />
          <Metric value={`${(targets.totalFluidMl / 1000).toFixed(1)} l`} label="płyny" />
          <Metric value={`${targets.totalSodiumMg} mg`} label="sód" />
        </View>
        <View style={styles.energyRow}>
          <Ionicons color={colors.accent} name="flame" size={19} />
          <Text style={styles.energyText}>Szacowany wydatek: około {targets.estimatedEnergyKcal} kcal</Text>
        </View>
      </Card>

      {!compact ? (
        <>
          <Card>
            <SectionTitle title={`Harmonogram · ${plan.events.length} przypomnień`} />
            <View style={styles.timeline}>
              {plan.events.map((event, index) => (
                <View key={event.id} style={styles.eventRow}>
                  <View style={styles.timelineRail}>
                    <View style={[styles.eventDot, event.type === 'fuel' ? styles.eventDotFuel : null]}>
                      <Ionicons
                        color={event.type === 'fuel' ? colors.white : colors.primary}
                        name={event.type === 'fuel' ? 'nutrition' : 'water'}
                        size={14}
                      />
                    </View>
                    {index < plan.events.length - 1 ? <View style={styles.timelineLine} /> : null}
                  </View>
                  <View style={styles.eventContent}>
                    <Text style={styles.eventMinute}>{event.minute}. minuta</Text>
                    <Text style={styles.eventTitle}>{event.title}</Text>
                    <Text style={styles.eventDetail}>{event.detail}</Text>
                  </View>
                </View>
              ))}
            </View>
          </Card>

          <Card tone="green">
            <SectionTitle title="Przed i po jeździe" />
            <View style={styles.recoveryBlock}>
              <Text style={styles.recoveryLabel}>2–3 godziny przed</Text>
              <Text style={styles.recoveryValue}>
                {targets.preRideCarbsG[0]}–{targets.preRideCarbsG[1]} g węglowodanów i normalny posiłek
              </Text>
              <ProgressBar progress={0.62} />
            </View>
            <View style={styles.recoveryBlock}>
              <Text style={styles.recoveryLabel}>Po treningu</Text>
              <Text style={styles.recoveryValue}>
                {targets.recoveryCarbsG[0]}–{targets.recoveryCarbsG[1]} g węglowodanów + {targets.recoveryProteinG[0]}–{targets.recoveryProteinG[1]} g białka
              </Text>
            </View>
          </Card>

          {targets.warnings.length > 0 ? (
            <Card tone="orange">
              <View style={styles.warningTitle}>
                <Ionicons color={colors.warning} name="alert-circle" size={20} />
                <Text style={styles.warningTitleText}>Ważne przed startem</Text>
              </View>
              {targets.warnings.map((warning) => (
                <Text key={warning} style={styles.warningText}>• {warning}</Text>
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {onRide ? <Button icon="navigate-circle" label="Przejdź do trybu jazdy" onPress={onRide} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  planTop: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  planTitleWrap: { flex: 1 },
  planEyebrow: { color: '#86D7B6', fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  planTitle: { color: colors.white, fontSize: 23, fontWeight: '800', marginTop: 5 },
  planSubtitle: { color: '#C4D8D1', fontSize: 13, lineHeight: 19, marginTop: 5 },
  bikeIcon: { width: 50, height: 50, borderRadius: 17, backgroundColor: '#1D715C', alignItems: 'center', justifyContent: 'center' },
  darkDivider: { height: 1, backgroundColor: '#28594C', marginVertical: spacing.lg },
  darkStats: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  darkValue: { color: colors.white, fontSize: 17, fontWeight: '800' },
  darkLabel: { color: '#AFC7BF', fontSize: 10, marginTop: 3 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  metrics: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  energyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  energyText: { color: colors.muted, fontSize: 13, flex: 1 },
  timeline: { marginTop: spacing.lg },
  eventRow: { flexDirection: 'row', minHeight: 82 },
  timelineRail: { width: 36, alignItems: 'center' },
  eventDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  eventDotFuel: { backgroundColor: colors.accent },
  timelineLine: { position: 'absolute', width: 2, backgroundColor: colors.line, top: 29, bottom: -1 },
  eventContent: { flex: 1, paddingLeft: spacing.sm, paddingBottom: spacing.lg },
  eventMinute: { color: colors.accent, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  eventTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', marginTop: 2 },
  eventDetail: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  recoveryBlock: { gap: spacing.sm, marginTop: spacing.lg },
  recoveryLabel: { color: colors.primary, fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  recoveryValue: { color: colors.ink, fontSize: 14, lineHeight: 21, fontWeight: '600' },
  warningTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  warningTitleText: { color: colors.warning, fontSize: 16, fontWeight: '800' },
  warningText: { color: '#6C4A24', fontSize: 13, lineHeight: 19, marginTop: 4 },
});
