import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Product, Profile, RidePlan, RideSession } from '../types';

export async function exportAnonymousReport({
  profile,
  products,
  plans,
  sessions,
}: {
  profile: Profile;
  products: Product[];
  plans: RidePlan[];
  sessions: RideSession[];
}): Promise<string> {
  const report = {
    format: 'rowerowy-plan-export-v1',
    exportedAt: new Date().toISOString(),
    profile: {
      weightKg: profile.weightKg,
      ftpW: profile.ftpW,
      maxHeartRate: profile.maxHeartRate,
      carbToleranceGPerHour: profile.carbToleranceGPerHour,
      sweatRateMlPerHour: profile.sweatRateMlPerHour,
      sweatSodiumMgPerLiter: profile.sweatSodiumMgPerLiter,
    },
    products: products.map(({ id: _id, ...product }) => product),
    plans: plans.map((plan) => ({
      ...plan,
      id: undefined,
      events: plan.events.map((event) => ({ ...event, id: undefined, productId: undefined })),
    })),
    sessions: sessions.map((session) => ({
      ...session,
      id: undefined,
      planId: undefined,
      consumption: session.consumption.map((entry) => ({
        ...entry,
        id: undefined,
        eventId: undefined,
        productId: undefined,
      })),
    })),
    note: 'Eksport nie zawiera imienia, identyfikatorów urządzeń ani punktów GPS.',
  };
  const fileName = `rowerowy-plan-${new Date().toISOString().slice(0, 10)}.json`;
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(report, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      dialogTitle: 'Udostępnij anonimowy raport',
      UTI: 'public.json',
    });
  }
  return uri;
}
