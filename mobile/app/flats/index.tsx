import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { runAIFlatHunter, type AIRecommendedProperty, type ExtractedRequirements } from '../../src/api/aiHunter';
import type { SeekerCard } from '../../src/api/flatmates';
import {
  DEFAULT_CONTACT_PHONE,
  fetchLocalities,
  fetchProperties,
  fetchSavedProperties,
  formatBhkLabel,
  formatFurnishingLabel,
  formatINR,
  toggleSavedProperty,
  type Locality,
  type PropertyItem,
} from '../../src/api/properties';
import { BudgetSlider } from '../../src/components/BudgetSlider';
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

export default function FlatsListScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{
    ai?: string;
    q?: string;
    locality?: string;
    bhk_type?: string;
    preferred_gender?: string;
    max_rent?: string;
  }>();

  const [aiMode, setAiMode] = useState(params.ai === '1');
  const [query, setQuery] = useState(params.q || '');
  const [selectedLocality, setSelectedLocality] = useState(params.locality || '');
  const [selectedBhk, setSelectedBhk] = useState(params.bhk_type || '');
  const [preferredGender, setPreferredGender] = useState(params.preferred_gender || '');
  const [sliderBudget, setSliderBudget] = useState<number | null>(
    params.max_rent && Number(params.max_rent) < 100000 ? Number(params.max_rent) : null
  );
  const [maxRent, setMaxRent] = useState(params.max_rent || '');
  const [showFilters, setShowFilters] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [selectedMapId, setSelectedMapId] = useState<string>('');

  const [localities, setLocalities] = useState<Locality[]>([]);
  const [items, setItems] = useState<(PropertyItem | AIRecommendedProperty)[]>([]);
  const [extracted, setExtracted] = useState<ExtractedRequirements | null>(null);
  const [suggestedFlatmates, setSuggestedFlatmates] = useState<SeekerCard[]>([]);
  const [emptyMessage, setEmptyMessage] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setMaxRent(sliderBudget !== null && sliderBudget < 100000 ? String(sliderBudget) : '');
    }, 180);
    return () => clearTimeout(t);
  }, [sliderBudget]);

  useEffect(() => {
    fetchLocalities().then(setLocalities).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setEmptyMessage(null);

    if (aiMode && query.trim().length >= 4 && !savedOnly) {
      runAIFlatHunter(query.trim())
        .then((res) => {
          setItems(res.results);
          setTotal(res.count);
          setExtracted(res.extracted_criteria);
          setSuggestedFlatmates(res.suggested_flatmates || []);
          setEmptyMessage(res.empty_state_message);
        })
        .catch((err: Error) => setError(err.message))
        .finally(() => setLoading(false));
      return;
    }

    setExtracted(null);
    setSuggestedFlatmates([]);
    const req = savedOnly
      ? fetchSavedProperties()
      : fetchProperties({
          q: query.trim() || undefined,
          locality: selectedLocality || undefined,
          bhk_type: selectedBhk || undefined,
          preferred_gender: preferredGender || undefined,
          max_rent: maxRent || undefined,
        });
    req
      .then((res) => {
        setItems(res.results);
        setTotal(res.count);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [aiMode, query, selectedLocality, selectedBhk, preferredGender, maxRent, savedOnly]);

  const handleBookmark = async (item: PropertyItem) => {
    if (!user) {
      router.push('/auth');
      return;
    }
    try {
      const nextSaved = await toggleSavedProperty(item.id, item.is_saved);
      setItems((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, is_saved: nextSaved } : p))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bookmark update failed.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.push('/(tabs)');
              }
            }}
          >
            <Image
              source={require('../../assets/logo-horizontal.png')}
              style={styles.logoImg}
              resizeMode="contain"
              accessibilityLabel="findmeflats."
            />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Pressable
              style={[styles.refinePill, preferredGender === 'female' && styles.chipSelected]}
              onPress={() => {
                setAiMode(false);
                setPreferredGender((prev) => (prev === 'female' ? '' : 'female'));
              }}
            >
              <Text
                style={[
                  styles.refinePillText,
                  preferredGender === 'female' && styles.chipTextSelected,
                ]}
              >
                Females only
              </Text>
            </Pressable>
            <Pressable
              style={[styles.refinePill, viewMode === 'map' && styles.chipSelected]}
              onPress={() => setViewMode((v) => (v === 'list' ? 'map' : 'list'))}
            >
              <Text style={[styles.refinePillText, viewMode === 'map' && styles.chipTextSelected]}>
                {viewMode === 'map' ? 'List view' : 'Map view'}
              </Text>
            </Pressable>
            {user && (
              <Pressable
                style={[styles.refinePill, savedOnly && styles.chipSelected]}
                onPress={() => setSavedOnly((v) => !v)}
              >
                <Text style={[styles.refinePillText, savedOnly && styles.chipTextSelected]}>
                  Liked
                </Text>
              </Pressable>
            )}
            <Pressable style={styles.refinePill} onPress={() => setShowFilters((v) => !v)}>
              <Text style={styles.refinePillText}>
                {showFilters ? 'Hide filters' : 'Refine search'}
              </Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.title}>Recommended flats</Text>
        <Text style={styles.subtitle}>
          {loading
            ? 'Finding matching listings...'
            : `${total} ${total === 1 ? 'match' : 'matches'} in Navi Mumbai`}
        </Text>

        {extracted && (
          <View style={styles.chipRow}>
            {extracted.bhk_types.map((b) => (
              <View key={b} style={styles.tagPill}>
                <Text style={styles.tagPillText}>{formatBhkLabel(b)}</Text>
              </View>
            ))}
            {extracted.localities.map((loc) => (
              <View key={loc} style={styles.tagPill}>
                <Text style={styles.tagPillText}>{loc.replace('-', ' ')}</Text>
              </View>
            ))}
            {extracted.max_budget && (
              <View style={styles.tagPill}>
                <Text style={styles.tagPillText}>≤ {formatINR(extracted.max_budget)}</Text>
              </View>
            )}
          </View>
        )}

        {suggestedFlatmates.length > 0 && (
          <View style={styles.filterCard}>
            <View style={styles.headerRow}>
              <Text style={styles.cardTitle}>Compatible flatmates</Text>
              <Pressable onPress={() => router.push('/(tabs)/matches')}>
                <Text style={{ color: bhkColors.textPrimary, fontSize: 12, fontWeight: '700' }}>
                  View all →
                </Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.chipRow}>
                {suggestedFlatmates.map((mate) => (
                  <View key={mate.id} style={styles.tagPill}>
                    <Text style={styles.tagPillText}>
                      {mate.full_name} · {mate.compatibility.score}% match
                    </Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        )}

        {showFilters && (
          <View style={styles.filterCard}>
            <TextInput
              style={styles.input}
              value={query}
              onChangeText={(txt) => {
                setAiMode(false);
                setQuery(txt);
              }}
              placeholder="Search locality or landmark..."
              placeholderTextColor={bhkColors.textSecondary}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.chipRow}>
                <Pressable
                  style={[styles.chip, !selectedLocality && styles.chipSelected]}
                  onPress={() => {
                    setAiMode(false);
                    setSelectedLocality('');
                  }}
                >
                  <Text style={[styles.chipText, !selectedLocality && styles.chipTextSelected]}>
                    All localities
                  </Text>
                </Pressable>
                {localities.map((loc) => {
                  const active = selectedLocality === loc.slug;
                  return (
                    <Pressable
                      key={loc.slug}
                      style={[styles.chip, active && styles.chipSelected]}
                      onPress={() => {
                        setAiMode(false);
                        setSelectedLocality(active ? '' : loc.slug);
                      }}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                        {loc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.chipRow}>
              {['pg', '1rk', '1bhk', '2bhk', '3bhk'].map((bhk) => {
                const active = selectedBhk === bhk;
                return (
                  <Pressable
                    key={bhk}
                    style={[styles.chip, active && styles.chipSelected]}
                    onPress={() => {
                      setAiMode(false);
                      setSelectedBhk(active ? '' : bhk);
                    }}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextSelected]}>
                      {formatBhkLabel(bhk)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <BudgetSlider
              value={sliderBudget}
              onChange={(nextVal) => {
                setAiMode(false);
                setSliderBudget(nextVal);
              }}
              compact
            />
          </View>
        )}

        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {loading ? (
          <ActivityIndicator color={bhkColors.primary} style={{ marginTop: 24 }} />
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No active flats match right now</Text>
            <Text style={styles.emptySub}>
              {emptyMessage || 'Try clearing filters or broadening your search.'}
            </Text>
            {aiMode && (
              <Pressable
                style={[styles.outlineBtn, { marginTop: 6 }]}
                onPress={() => {
                  setAiMode(false);
                  setQuery('');
                }}
              >
                <Text style={styles.outlineBtnText}>Browse all active flats</Text>
              </Pressable>
            )}
          </View>
        ) : viewMode === 'map' ? (
          (() => {
            const validItems = items.filter(
              (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
            );
            const selectedMapItem =
              validItems.find((p) => p.id === selectedMapId) || validItems[0] || items[0];
            const lats = validItems.map((p) => p.latitude);
            const lons = validItems.map((p) => p.longitude);
            const minLat = Math.min(...lats, 19.01);
            const maxLat = Math.max(...lats, 19.085);
            const minLon = Math.min(...lons, 72.99);
            const maxLon = Math.max(...lons, 73.08);
            const latSpan = Math.max(maxLat - minLat, 0.02);
            const lonSpan = Math.max(maxLon - minLon, 0.02);

            return (
              <View style={styles.card}>
                <View style={{ padding: 14, gap: 12 }}>
                  <View style={styles.headerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>Navi Mumbai Map View</Text>
                      <Text style={styles.cardSub}>
                        Tap any pin to preview rent and open directions in Google Maps
                      </Text>
                    </View>
                    {selectedMapItem && (
                      <Pressable
                        style={styles.refinePill}
                        onPress={() => {
                          const q = encodeURIComponent(
                            `${selectedMapItem.latitude},${selectedMapItem.longitude} (${selectedMapItem.title})`
                          );
                          void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`);
                        }}
                      >
                        <Text style={styles.refinePillText}>Google Maps ↗</Text>
                      </Pressable>
                    )}
                  </View>

                  <View
                    style={{
                      height: 240,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: bhkColors.border,
                      backgroundColor: bhkColors.surfaceMuted,
                      position: 'relative',
                      overflow: 'hidden',
                    }}
                  >
                    {validItems.map((prop) => {
                      const leftPct = 14 + ((prop.longitude - minLon) / lonSpan) * 72;
                      const topPct = 14 + (1 - (prop.latitude - minLat) / latSpan) * 72;
                      const active = selectedMapItem?.id === prop.id;
                      return (
                        <Pressable
                          key={prop.id}
                          onPress={() => setSelectedMapId(prop.id)}
                          style={{
                            position: 'absolute',
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            transform: [{ translateX: -46 }, { translateY: -14 }],
                            backgroundColor: active ? bhkColors.primary : bhkColors.surface,
                            borderColor: active ? bhkColors.primary : bhkColors.textPrimary,
                            borderWidth: 1.5,
                            borderRadius: 6,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            zIndex: active ? 5 : 2,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color: active ? bhkColors.onPrimary : bhkColors.textPrimary,
                            }}
                          >
                            {formatINR(prop.cost_summary.monthly_rent_share)} · {prop.locality.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {selectedMapItem && (
                    <View
                      style={{
                        backgroundColor: bhkColors.surfaceCard,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: bhkColors.border,
                        padding: 12,
                        gap: 8,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Text style={[styles.cardTitle, { flex: 1 }]}>{selectedMapItem.title}</Text>
                        {(selectedMapItem.preferred_gender === 'female' ||
                          selectedMapItem.preferred_gender === 'male') && (
                          <View style={styles.genderPill}>
                            <Text style={styles.genderPillText}>
                              {selectedMapItem.preferred_gender === 'female'
                                ? 'For Females'
                                : 'For Males'}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.cardSub}>
                        {formatBhkLabel(selectedMapItem.bhk_type)} · {selectedMapItem.locality.name} ·{' '}
                        {formatINR(selectedMapItem.cost_summary.monthly_rent_share)}/person
                      </Text>
                      <View style={styles.btnRow}>
                        <Pressable
                          style={styles.outlineBtn}
                          onPress={() => {
                            const q = encodeURIComponent(
                              `${selectedMapItem.latitude},${selectedMapItem.longitude} (${selectedMapItem.title})`
                            );
                            void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`);
                          }}
                        >
                          <Text style={styles.outlineBtnText}>Directions ↗</Text>
                        </Pressable>
                        <Pressable
                          style={styles.primaryBtn}
                          onPress={() => router.push(`/flats/${selectedMapItem.id}`)}
                        >
                          <Text style={styles.primaryBtnText}>View listing →</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>
              </View>
            );
          })()
        ) : (
          items.map((item) => {
            const primary = item.images.find((i) => i.is_primary) || item.images[0];
            const reason = 'recommendation_reason' in item ? item.recommendation_reason : null;
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.mediaBox}>
                  {primary ? (
                    <Image source={{ uri: primary.image_url }} style={styles.image} />
                  ) : (
                    <View style={styles.imagePlaceholder}>
                      <Text style={styles.placeholderText}>
                        {formatBhkLabel(item.bhk_type)} • {item.locality.name}
                      </Text>
                    </View>
                  )}

                  {item.is_verified && (
                    <View style={styles.verifiedBadge}>
                      <Text style={styles.verifiedText}>✓ Verified</Text>
                    </View>
                  )}

                  <Pressable
                    style={styles.bookmarkBtn}
                    onPress={() => void handleBookmark(item)}
                  >
                    <Ionicons
                      name={item.is_saved ? 'heart' : 'heart-outline'}
                      size={18}
                      color={item.is_saved ? bhkColors.primary : bhkColors.textPrimary}
                    />
                  </Pressable>
                </View>

                <View style={styles.cardBody}>
                  <View style={styles.headerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>
                        {formatBhkLabel(item.bhk_type)} • {item.locality.name}
                      </Text>
                      <Text style={styles.cardSub}>
                        {item.nearby_landmark || item.display_address}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.priceText}>
                        {formatINR(item.cost_summary.monthly_rent_share)}
                        <Text style={styles.priceUnit}>/person</Text>
                      </Text>
                      <Text style={styles.estTotal}>
                        Est. total {formatINR(item.cost_summary.total_estimated_monthly_per_person)}
                        /mo
                      </Text>
                    </View>
                  </View>

                  <View style={styles.chipRow}>
                    <View style={styles.tagPill}>
                      <Text style={styles.tagPillText}>
                        {formatFurnishingLabel(item.furnishing_status)}
                      </Text>
                    </View>
                    <View style={styles.tagPill}>
                      <Text style={styles.tagPillText}>
                        {item.available_rooms} {item.available_rooms === 1 ? 'room' : 'rooms'} open
                      </Text>
                    </View>
                    {(item.preferred_gender === 'female' || item.preferred_gender === 'male') && (
                      <View style={styles.genderPill}>
                        <Text style={styles.genderPillText}>
                          {item.preferred_gender === 'female' ? 'For Females' : 'For Males'}
                        </Text>
                      </View>
                    )}
                  </View>

                  {reason && (
                    <View style={styles.reasonBox}>
                      <Text style={styles.reasonText}>✓ {reason}</Text>
                    </View>
                  )}

                  <Pressable
                    onPress={() => {
                      const phone = (item.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE).replace(
                        /\s+/g,
                        ''
                      );
                      void Linking.openURL(`tel:${phone}`);
                    }}
                    style={{ marginBottom: 4 }}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: bhkColors.primary }}>
                      Call to enquire: {item.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE}
                    </Text>
                  </Pressable>

                  <View style={styles.btnRow}>
                    <Pressable
                      style={styles.outlineBtn}
                      onPress={() => router.push(`/flats/${item.id}`)}
                    >
                      <Text style={styles.outlineBtnText}>View details</Text>
                    </Pressable>
                    <Pressable
                      style={styles.primaryBtn}
                      onPress={() => router.push(`/flats/${item.id}`)}
                    >
                      <Text style={styles.primaryBtnText}>Schedule visit</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: bhkColors.canvas },
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logoImg: {
    width: 132,
    height: 25,
  },
  refinePill: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  refinePillText: { fontSize: 12, fontWeight: '600', color: bhkColors.textPrimary },
  title: { fontSize: 22, fontWeight: '700', color: bhkColors.textPrimary },
  subtitle: { fontSize: 13, color: bhkColors.textSecondary, marginTop: -8 },
  filterCard: {
    backgroundColor: bhkColors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 12,
    gap: 10,
  },
  input: {
    backgroundColor: bhkColors.surfaceMuted,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: bhkColors.textPrimary,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  chipSelected: { backgroundColor: bhkColors.primary, borderColor: bhkColors.primary },
  chipText: { fontSize: 12, fontWeight: '500', color: bhkColors.textPrimary },
  chipTextSelected: { color: bhkColors.onPrimary, fontWeight: '700' },
  card: {
    backgroundColor: bhkColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: bhkColors.border,
    overflow: 'hidden',
  },
  mediaBox: { height: 180, backgroundColor: bhkColors.surfaceMuted, position: 'relative' },
  image: { width: '100%', height: '100%' },
  imagePlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  placeholderText: { fontSize: 13, fontWeight: '600', color: bhkColors.textSecondary },
  verifiedBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: bhkColors.verifiedBg,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  verifiedText: { color: bhkColors.verifiedText, fontSize: 11, fontWeight: '600' },
  bookmarkBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: bhkColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { padding: 14, gap: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: bhkColors.textPrimary },
  cardSub: { fontSize: 12, color: bhkColors.textSecondary, marginTop: 2 },
  priceText: { fontSize: 15, fontWeight: '700', color: bhkColors.textPrimary },
  priceUnit: { fontSize: 11, fontWeight: '400', color: bhkColors.textSecondary },
  estTotal: { fontSize: 11, color: bhkColors.textSecondary, marginTop: 2 },
  tagPill: {
    backgroundColor: bhkColors.surfaceMuted,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  tagPillText: { fontSize: 11, fontWeight: '500', color: bhkColors.textPrimary },
  genderPill: {
    backgroundColor: bhkColors.primarySoft,
    borderWidth: 1.5,
    borderColor: bhkColors.primary,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
  },
  genderPillText: { fontSize: 11.5, fontWeight: '800', color: bhkColors.textPrimary },
  reasonBox: {
    backgroundColor: bhkColors.surfaceMuted,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    padding: 10,
  },
  reasonText: { fontSize: 12, color: bhkColors.textPrimary, lineHeight: 17 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  outlineBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  outlineBtnText: { fontSize: 13, fontWeight: '600', color: bhkColors.textPrimary },
  primaryBtn: {
    flex: 1,
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 13, fontWeight: '700', color: bhkColors.onPrimary },
  emptyCard: {
    backgroundColor: bhkColors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 18,
    gap: 6,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: bhkColors.textPrimary },
  emptySub: { fontSize: 13, color: bhkColors.textSecondary },
  errorCard: { backgroundColor: bhkColors.dangerBg, borderRadius: 12, padding: 12 },
  errorText: { color: bhkColors.dangerText, fontSize: 13, fontWeight: '600' },
});
