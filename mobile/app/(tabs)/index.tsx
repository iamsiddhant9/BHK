import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchProperties,
  formatBhkLabel,
  formatINR,
  type PropertyItem,
} from '../../src/api/properties';
import { bhkColors } from '../../src/theme/tokens';

const QUICK_PICKS = [
  'Near my college',
  'Under ₹10,000',
  'Need a flatmate',
  'Ready to move',
  'Fully furnished',
];

const NEIGHBOURHOODS = [
  { slug: 'nerul', name: 'Nerul', hint: 'Terna & Station', image: require('../../assets/localities/nerul.jpg') },
  { slug: 'seawoods', name: 'Seawoods', hint: 'Grand Central', image: require('../../assets/localities/seawoods.jpg') },
  { slug: 'kharghar', name: 'Kharghar', hint: 'Metro & NIFT', image: require('../../assets/localities/kharghar.jpg') },
  { slug: 'cbd-belapur', name: 'Belapur', hint: 'CBD & Station', image: require('../../assets/localities/cbd-belapur.jpg') },
  { slug: 'vashi', name: 'Vashi', hint: 'Sector 17 Hub', image: require('../../assets/localities/vashi.jpg') },
  { slug: 'sanpada', name: 'Sanpada', hint: 'Palm Beach', image: require('../../assets/localities/sanpada.jpg') },
  { slug: 'juinagar', name: 'Juinagar', hint: 'DY Patil Area', image: require('../../assets/localities/juinagar.jpg') },
];

export default function HomeScreen() {
  const router = useRouter();
  const [query, setQuery] = useState(
    'I need a 2BHK in Nerul or Seawoods, budget ₹10,000 per person, near Terna College. I need one compatible flatmate.'
  );
  const [featured, setFeatured] = useState<PropertyItem[]>([]);

  useEffect(() => {
    fetchProperties()
      .then((res) => setFeatured(res.results.slice(0, 4)))
      .catch(() => {});
  }, []);

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topBar}>
          <Image
            source={require('../../assets/logo-horizontal.png')}
            style={styles.logoImg}
            resizeMode="contain"
            accessibilityLabel="bhk."
          />
          <View style={styles.pillBadge}>
            <Text style={styles.pillBadgeText}>Navi Mumbai</Text>
          </View>
        </View>

        <Text style={styles.eyebrow}>ZERO-BROKERAGE • VERIFIED HOMES</Text>
        <Text style={styles.title}>Finding flats and flatmates, ab baaye haath ka khel.</Text>
        <Text style={styles.subtitle}>
          Verified zero-brokerage homes and compatible flatmates across Navi Mumbai.
        </Text>

        <View style={styles.topActionRow}>
          <Pressable style={styles.topPrimaryBtn} onPress={() => router.push('/flats')}>
            <Text style={styles.primaryBtnText}>Find a Flat →</Text>
          </Pressable>
          <Pressable style={styles.topNavyBtn} onPress={() => router.push('/(tabs)/matches')}>
            <Text style={styles.primaryBtnText}>Find Flatmates →</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <TextInput
            style={styles.promptBox}
            multiline
            value={query}
            onChangeText={setQuery}
            placeholder="Describe your ideal flat or flatmate..."
            placeholderTextColor={bhkColors.textSecondary}
          />
          <Pressable
            style={styles.primaryBtn}
            onPress={() =>
              router.push({ pathname: '/flats', params: { ai: '1', q: query.trim() } })
            }
          >
            <Text style={styles.primaryBtnText}>Find my flat →</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionLabel}>Tap to refine</Text>
        <View style={styles.chipsWrap}>
          {QUICK_PICKS.map((pick) => (
            <Pressable
              key={pick}
              style={styles.chip}
              onPress={() => {
                if (!query.toLowerCase().includes(pick.toLowerCase())) {
                  setQuery((prev) => `${prev.trim()} ${pick}.`.trim());
                }
              }}
            >
              <Text style={styles.chipText}>+ {pick}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Explore neighbourhoods</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.horizontalRow}>
            {NEIGHBOURHOODS.map((loc) => (
              <Pressable
                key={loc.slug}
                style={styles.localityCard}
                onPress={() =>
                  router.push({ pathname: '/flats', params: { locality: loc.slug } })
                }
              >
                <Image source={loc.image} style={styles.localityImg} />
                <View style={styles.localityBody}>
                  <Text style={styles.localityName}>{loc.name}</Text>
                  <Text style={styles.localityHint}>{loc.hint}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {featured.length > 0 && (
          <>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionLabel}>Verified flats nearby</Text>
              <Pressable onPress={() => router.push('/flats')}>
                <Text style={styles.seeAllText}>See all →</Text>
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.horizontalRow}>
                {featured.map((item) => {
                  const primary = item.images.find((i) => i.is_primary) || item.images[0];
                  return (
                    <Pressable
                      key={item.id}
                      style={styles.featuredCard}
                      onPress={() => router.push(`/flats/${item.id}`)}
                    >
                      <View style={styles.featuredMedia}>
                        {primary ? (
                          <Image source={{ uri: primary.image_url }} style={styles.featuredImg} />
                        ) : (
                          <View style={styles.featuredPlaceholder}>
                            <Text style={styles.localityHint}>{item.locality.name}</Text>
                          </View>
                        )}
                        {item.is_verified && (
                          <View style={styles.verifiedTag}>
                            <Text style={styles.verifiedTagText}>✓ Verified</Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.featuredBody}>
                        <Text style={styles.featuredTitle} numberOfLines={1}>
                          {formatBhkLabel(item.bhk_type)} • {item.locality.name}
                        </Text>
                        <Text style={styles.featuredPrice}>
                          {formatINR(item.cost_summary.monthly_rent_share)}/person
                        </Text>
                        <Text style={styles.featuredMeta} numberOfLines={1}>
                          {item.nearby_landmark || item.display_address}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: bhkColors.canvas },
  container: { padding: 18, paddingBottom: 32 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  logoImg: { width: 102, height: 31 },
  pillBadge: {
    backgroundColor: bhkColors.textPrimary,
    borderWidth: 1,
    borderColor: bhkColors.textPrimary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  pillBadgeText: { color: bhkColors.surface, fontSize: 12, fontWeight: '700' },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: bhkColors.textPrimary,
    backgroundColor: bhkColors.primarySoft,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
    marginBottom: 8,
  },
  title: {
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '700',
    color: bhkColors.textPrimary,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: bhkColors.textSecondary,
    marginBottom: 16,
  },
  topActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  topPrimaryBtn: {
    flex: 1,
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  topNavyBtn: {
    flex: 1,
    backgroundColor: bhkColors.textPrimary,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  card: {
    backgroundColor: bhkColors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 14,
    gap: 12,
  },
  promptBox: {
    backgroundColor: bhkColors.surfaceMuted,
    borderRadius: 8,
    padding: 12,
    minHeight: 88,
    fontSize: 14,
    lineHeight: 20,
    color: bhkColors.textPrimary,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { color: bhkColors.onPrimary, fontWeight: '700', fontSize: 15 },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  seeAllText: { fontSize: 12, fontWeight: '700', color: bhkColors.textPrimary },
  sectionLabel: {
    marginTop: 20,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: '700',
    color: bhkColors.textPrimary,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 6,
  },
  chipText: { fontSize: 12, color: bhkColors.textPrimary, fontWeight: '500' },
  horizontalRow: { flexDirection: 'row', gap: 10 },
  localityCard: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 10,
    overflow: 'hidden',
    width: 142,
  },
  localityImg: {
    width: '100%',
    height: 82,
    backgroundColor: bhkColors.surfaceMuted,
  },
  localityBody: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  localityName: { fontSize: 13, fontWeight: '700', color: bhkColors.textPrimary },
  localityHint: { fontSize: 11, color: bhkColors.textSecondary },
  featuredCard: {
    width: 224,
    backgroundColor: bhkColors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: bhkColors.border,
    overflow: 'hidden',
  },
  featuredMedia: {
    height: 120,
    backgroundColor: bhkColors.surfaceMuted,
    position: 'relative',
  },
  featuredImg: { width: '100%', height: '100%' },
  featuredPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  verifiedTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: bhkColors.verifiedBg,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  verifiedTagText: { fontSize: 10, fontWeight: '700', color: bhkColors.verifiedText },
  featuredBody: { padding: 11, gap: 3 },
  featuredTitle: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  featuredPrice: { fontSize: 13, fontWeight: '700', color: bhkColors.textPrimary },
  featuredMeta: { fontSize: 11, color: bhkColors.textSecondary },
  shortcutList: { marginTop: 20, gap: 10 },
  shortcutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: bhkColors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 14,
    gap: 10,
  },
  shortcutTitle: { fontSize: 15, fontWeight: '700', color: bhkColors.textPrimary },
  shortcutSub: { fontSize: 12, color: bhkColors.textSecondary, marginTop: 2 },
  shortcutArrow: { fontSize: 18, fontWeight: '700', color: bhkColors.textPrimary },
});
