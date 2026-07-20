import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Badge, Button, Card, EmptyState, Field, Header, Screen } from '../components/ui';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';
import { Product, ProductCategory } from '../types';
import { createId, formatPln, parsePolishNumber } from '../utils/format';

type Filter = 'all' | 'fuel' | 'drink' | 'low';

interface ProductForm {
  id: string;
  name: string;
  category: ProductCategory;
  servingLabel: string;
  carbsG: string;
  fluidMl: string;
  sodiumMg: string;
  caffeineMg: string;
  pricePln: string;
  stock: string;
  favorite: boolean;
}

const categoryLabels: Record<ProductCategory, string> = {
  gel: 'Żel',
  drink: 'Napój',
  bar: 'Baton',
  food: 'Jedzenie',
  water: 'Woda',
};

function emptyForm(): ProductForm {
  return {
    id: createId('product'),
    name: '',
    category: 'gel',
    servingLabel: '1 porcja',
    carbsG: '25',
    fluidMl: '0',
    sodiumMg: '100',
    caffeineMg: '0',
    pricePln: '0',
    stock: '1',
    favorite: false,
  };
}

function toForm(product: Product): ProductForm {
  return {
    ...product,
    carbsG: String(product.carbsG),
    fluidMl: String(product.fluidMl),
    sodiumMg: String(product.sodiumMg),
    caffeineMg: String(product.caffeineMg),
    pricePln: String(product.pricePln).replace('.', ','),
    stock: String(product.stock),
  };
}

export function ProductsScreen() {
  const { products, upsertProduct, removeProduct } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [form, setForm] = useState<ProductForm | null>(null);
  const [saving, setSaving] = useState(false);

  const visible = useMemo(() => {
    if (filter === 'fuel') return products.filter((product) => ['gel', 'bar', 'food'].includes(product.category));
    if (filter === 'drink') return products.filter((product) => ['drink', 'water'].includes(product.category));
    if (filter === 'low') return products.filter((product) => product.stock <= 1);
    return products;
  }, [filter, products]);

  const totalCarbs = products.reduce((sum, product) => sum + product.carbsG * product.stock, 0);
  const totalCost = products.reduce((sum, product) => sum + product.pricePln * product.stock, 0);

  const adjustStock = async (product: Product, delta: number) => {
    await upsertProduct({ ...product, stock: Math.max(0, product.stock + delta) });
  };

  const save = async () => {
    if (!form) return;
    if (!form.name.trim()) return Alert.alert('Brakuje nazwy', 'Wpisz nazwę produktu.');
    const product: Product = {
      id: form.id,
      name: form.name.trim(),
      category: form.category,
      servingLabel: form.servingLabel.trim() || '1 porcja',
      carbsG: Math.max(0, parsePolishNumber(form.carbsG)),
      fluidMl: Math.max(0, parsePolishNumber(form.fluidMl)),
      sodiumMg: Math.max(0, parsePolishNumber(form.sodiumMg)),
      caffeineMg: Math.max(0, parsePolishNumber(form.caffeineMg)),
      pricePln: Math.max(0, parsePolishNumber(form.pricePln)),
      stock: Math.max(0, Math.round(parsePolishNumber(form.stock))),
      favorite: form.favorite,
    };
    if (product.caffeineMg > 200) return Alert.alert('Sprawdź kofeinę', 'Jedna porcja nie może przekraczać 200 mg kofeiny.');
    try {
      setSaving(true);
      await upsertProduct(product);
      setForm(null);
    } catch (caught) {
      Alert.alert('Nie udało się zapisać', caught instanceof Error ? caught.message : 'Spróbuj ponownie.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (product: Product) => {
    Alert.alert('Usunąć produkt?', product.name, [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Usuń', style: 'destructive', onPress: () => void removeProduct(product.id) },
    ]);
  };

  return (
    <>
      <Screen>
        <Header
          eyebrow="MAGAZYN"
          title="Jedzenie i bidony"
          subtitle="Plan korzysta z tego, co rzeczywiście masz pod ręką."
          action={<Button compact icon="add" label="Dodaj" onPress={() => setForm(emptyForm())} />}
        />

        <Card tone="dark">
          <Text style={styles.inventoryEyebrow}>ŁĄCZNE ZAPASY</Text>
          <View style={styles.inventoryStats}>
            <View><Text style={styles.inventoryValue}>{products.reduce((sum, product) => sum + product.stock, 0)}</Text><Text style={styles.inventoryLabel}>porcji</Text></View>
            <View><Text style={styles.inventoryValue}>{totalCarbs} g</Text><Text style={styles.inventoryLabel}>węglowodanów</Text></View>
            <View><Text style={styles.inventoryValue}>{formatPln(totalCost)}</Text><Text style={styles.inventoryLabel}>wartość</Text></View>
          </View>
        </Card>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {([
            ['all', 'Wszystkie'],
            ['fuel', 'Jedzenie'],
            ['drink', 'Napoje'],
            ['low', 'Mało / brak'],
          ] as Array<[Filter, string]>).map(([value, label]) => (
            <Pressable key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.filterActive]}>
              <Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {visible.length === 0 ? (
          <Card>
            <EmptyState icon="basket" title="Brak produktów" description="Dodaj produkt albo wybierz inny filtr." action={<Button compact label="Dodaj produkt" onPress={() => setForm(emptyForm())} />} />
          </Card>
        ) : (
          <View style={styles.productList}>
            {visible.map((product) => (
              <Card key={product.id}>
                <View style={styles.productTop}>
                  <View style={[styles.productIcon, product.category === 'drink' || product.category === 'water' ? styles.productIconDrink : null]}>
                    <Ionicons color={product.category === 'drink' || product.category === 'water' ? colors.blue : colors.accent} name={product.category === 'drink' || product.category === 'water' ? 'water' : 'nutrition'} size={23} />
                  </View>
                  <View style={styles.productText}>
                    <View style={styles.nameRow}>
                      <Text style={styles.productName}>{product.name}</Text>
                      {product.favorite ? <Ionicons color={colors.accent} name="star" size={15} /> : null}
                    </View>
                    <Text style={styles.serving}>{product.servingLabel} · {formatPln(product.pricePln)}</Text>
                  </View>
                  <Pressable onPress={() => setForm(toForm(product))} hitSlop={12}>
                    <Ionicons color={colors.muted} name="create-outline" size={22} />
                  </Pressable>
                </View>
                <View style={styles.nutrients}>
                  <Badge label={`${product.carbsG} g CHO`} tone="green" />
                  {product.fluidMl > 0 ? <Badge label={`${product.fluidMl} ml`} tone="blue" /> : null}
                  {product.sodiumMg > 0 ? <Badge label={`${product.sodiumMg} mg sodu`} tone="orange" /> : null}
                  {product.caffeineMg > 0 ? <Badge label={`${product.caffeineMg} mg kofeiny`} tone="red" /> : null}
                </View>
                <View style={styles.stockRow}>
                  <Text style={[styles.stockLabel, product.stock <= 1 && styles.stockLow]}>{product.stock === 0 ? 'Brak w magazynie' : `W magazynie: ${product.stock}`}</Text>
                  <View style={styles.counter}>
                    <Pressable accessibilityLabel={`Odejmij ${product.name}`} onPress={() => void adjustStock(product, -1)} style={styles.counterButton}><Ionicons color={colors.primary} name="remove" size={20} /></Pressable>
                    <Text style={styles.counterValue}>{product.stock}</Text>
                    <Pressable accessibilityLabel={`Dodaj ${product.name}`} onPress={() => void adjustStock(product, 1)} style={styles.counterButton}><Ionicons color={colors.primary} name="add" size={20} /></Pressable>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )}
      </Screen>

      <Modal animationType="slide" visible={Boolean(form)} onRequestClose={() => setForm(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalRoot}>
          <View style={styles.modalHeader}>
            <Pressable onPress={() => setForm(null)} hitSlop={12}><Ionicons color={colors.ink} name="close" size={28} /></Pressable>
            <Text style={styles.modalTitle}>{products.some((product) => product.id === form?.id) ? 'Edytuj produkt' : 'Nowy produkt'}</Text>
            <View style={{ width: 28 }} />
          </View>
          {form ? (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalContent}>
              <Field label="Nazwa" value={form.name} onChangeText={(value) => setForm({ ...form, name: value })} placeholder="np. Żel malinowy" />
              <Text style={styles.categoryLabel}>Rodzaj</Text>
              <View style={styles.categories}>
                {(Object.keys(categoryLabels) as ProductCategory[]).map((category) => (
                  <Pressable key={category} onPress={() => setForm({ ...form, category })} style={[styles.category, form.category === category && styles.categoryActive]}>
                    <Text style={[styles.categoryText, form.category === category && styles.categoryTextActive]}>{categoryLabels[category]}</Text>
                  </Pressable>
                ))}
              </View>
              <Field label="Opis porcji" value={form.servingLabel} onChangeText={(value) => setForm({ ...form, servingLabel: value })} />
              <View style={styles.twoColumns}>
                <View style={styles.column}><Field label="Węglowodany" value={form.carbsG} onChangeText={(value) => setForm({ ...form, carbsG: value })} keyboardType="decimal-pad" suffix="g" /></View>
                <View style={styles.column}><Field label="Płyn" value={form.fluidMl} onChangeText={(value) => setForm({ ...form, fluidMl: value })} keyboardType="number-pad" suffix="ml" /></View>
              </View>
              <View style={styles.twoColumns}>
                <View style={styles.column}><Field label="Sód" value={form.sodiumMg} onChangeText={(value) => setForm({ ...form, sodiumMg: value })} keyboardType="number-pad" suffix="mg" /></View>
                <View style={styles.column}><Field label="Kofeina" value={form.caffeineMg} onChangeText={(value) => setForm({ ...form, caffeineMg: value })} keyboardType="number-pad" suffix="mg" /></View>
              </View>
              <View style={styles.twoColumns}>
                <View style={styles.column}><Field label="Cena porcji" value={form.pricePln} onChangeText={(value) => setForm({ ...form, pricePln: value })} keyboardType="decimal-pad" suffix="zł" /></View>
                <View style={styles.column}><Field label="Liczba porcji" value={form.stock} onChangeText={(value) => setForm({ ...form, stock: value })} keyboardType="number-pad" /></View>
              </View>
              <View style={styles.favoriteRow}>
                <View style={styles.favoriteText}><Text style={styles.favoriteTitle}>Ulubiony produkt</Text><Text style={styles.favoriteHint}>Będzie częściej wybierany do planu.</Text></View>
                <Switch value={form.favorite} onValueChange={(value) => setForm({ ...form, favorite: value })} trackColor={{ false: colors.line, true: '#8BCAB0' }} thumbColor={form.favorite ? colors.primary : '#FFFFFF'} />
              </View>
              <Button loading={saving} label="Zapisz produkt" onPress={() => void save()} />
              {products.some((product) => product.id === form.id) ? <Button variant="ghost" label="Usuń produkt" icon="trash" onPress={() => { const product = products.find((item) => item.id === form.id); if (product) { setForm(null); confirmDelete(product); } }} /> : null}
            </ScrollView>
          ) : null}
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  inventoryEyebrow: { color: '#86D7B6', fontSize: 11, fontWeight: '900', letterSpacing: 1.1 },
  inventoryStats: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, marginTop: spacing.lg },
  inventoryValue: { color: colors.white, fontSize: 18, fontWeight: '800' },
  inventoryLabel: { color: '#AFC7BF', fontSize: 10, marginTop: 3 },
  filters: { gap: spacing.sm },
  filter: { paddingHorizontal: 14, paddingVertical: 9, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill },
  filterActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  filterTextActive: { color: colors.white },
  productList: { gap: spacing.md },
  productTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  productIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  productIconDrink: { backgroundColor: colors.blueSoft },
  productText: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  productName: { color: colors.ink, fontSize: 16, fontWeight: '800', flexShrink: 1 },
  serving: { color: colors.muted, fontSize: 11, marginTop: 4 },
  nutrients: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  stockRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.line, marginTop: spacing.lg, paddingTop: spacing.md },
  stockLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  stockLow: { color: colors.danger },
  counter: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.background, borderRadius: radius.md, overflow: 'hidden' },
  counterButton: { width: 38, height: 36, alignItems: 'center', justifyContent: 'center' },
  counterValue: { color: colors.ink, fontSize: 15, fontWeight: '800', minWidth: 26, textAlign: 'center' },
  modalRoot: { flex: 1, backgroundColor: colors.background, paddingTop: Platform.OS === 'android' ? 28 : 0 },
  modalHeader: { height: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.surface },
  modalTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  modalContent: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 60 },
  categoryLabel: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  category: { paddingHorizontal: 12, paddingVertical: 9, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill },
  categoryActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  categoryText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  categoryTextActive: { color: colors.primaryDark },
  twoColumns: { flexDirection: 'row', gap: spacing.md },
  column: { flex: 1 },
  favoriteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, padding: spacing.md },
  favoriteText: { flex: 1 },
  favoriteTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  favoriteHint: { color: colors.muted, fontSize: 11, marginTop: 3 },
});
