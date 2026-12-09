import { Ionicons } from '@expo/vector-icons';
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
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

type HomeIntent = 'flats' | 'flatmates' | 'owner';

const BHK_OPTIONS = [
  { value: '1rk', label: '1 RK' },
  { value: '1bhk', label: '1 BHK' },
  { value: '2bhk', label: '2 BHK' },
  { value: '3bhk', label: '3 BHK' },
];

const HOME_CATEGORIES = [
  {
    title: 'Shared 2BHK & 3BHKs',
    sub: 'Living room + private room split',
    bhk: '2bhk',
    image: require('../../assets/hero-living.jpg'),
  },
  {
    title: '1RK & 1BHK Spaces',
    sub: 'Compact & quiet near campus',
    bhk: '1bhk',
    image: require('../../assets/hero-bedroom.jpg'),
  },
  {
    title: 'Gated Societies',
    sub: 'Furnished & verified complexes',
    bhk: '',
    image: require('../../assets/hero-building.jpg'),
  },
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
  const { user } = useAuth();

  const [intent, setIntent] = useState<HomeIntent>('flats');
  const [selectedLocality, setSelectedLocality] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBhk, setSelectedBhk] = useState('');
  const [under25k, setUnder25k] = useState(false);
  const [featured, setFeatured] = useState<PropertyItem[]>([]);

  useEffect(() => {
    fetchProperties()
      .then((res) => setFeatured(res.results.slice(0, 4)))
      .catch(() => {});
  }, []);

  const openFilterSearch = () => {
    const params: Record<string, string> = {};
    if (selectedLocality) params.locality = selectedLocality;
    if (selectedBhk) params.bhk_type = selectedBhk;
    if (under25k) params.max_rent = '25000';
    if (searchQuery.trim()) params.q = searchQuery.trim();
    router.push({ pathname: '/flats', params });
  };

  const openAiSearch = () => {
    const fallbackPrompt = [
      selectedBhk ? `${selectedBhk.toUpperCase()} flat` : '2BHK flat',
      selectedLocality ? `in ${selectedLocality.replace('-', ' ')}` : 'in Nerul or Seawoods',
      under25k ? 'under ₹25000 total' : 'budget ₹10000 per person',
      searchQuery.trim(),
    ]
      .filter(Boolean)
      .join(' ');
    const q = searchQuery.trim().length >= 4 ? searchQuery.trim() : fallbackPrompt;
    router.push({ pathname: '/flats', params: { ai: '1', q } });
  };

  const openOwnerFlow = () => {
    if (user?.role === 'owner' || user?.role === 'admin') {
      router.push('/owner');
      return;
    }
    router.push('/auth');
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* 1. Context Top Bar */}
        <View style={styles.topBar}>
          <Image
            source={require('../../assets/logo-horizontal.png')}
            style={styles.logoImg}
            resizeMode="contain"
            accessibilityLabel="bhk."
          />
          <View style={styles.topRight}>
            <View style={styles.cityPill}>
              <Ionicons name="location" size={12} color={bhkColors.primary} />
              <Text style={styles.cityPillText}>Navi Mumbai</Text>
            </View>
            <Pressable
              style={styles.profileChip}
              onPress={() => router.push(user ? '/(tabs)/profile' : '/auth')}
              accessibilityLabel="Account"
            >
              <Ionicons name="person-outline" size={15} color={bhkColors.textPrimary} />
            </Pressable>
          </View>
        </View>

        <Text style={styles.kicker}>NAVI MUMBAI • ZERO BROKERAGE</Text>
        <Text style={styles.title}>Find your flat or flatmate fast.</Text>

        {/* 2. Intent Switcher + Unified Search Widget */}
        <View style={styles.searchShell}>
          <View style={styles.tabsRow}>
            {(
              [
                { key: 'flats', label: 'Find Flats' },
                { key: 'flatmates', label: 'Flatmates' },
                { key: 'owner', label: 'List Flat' },
              ] as const
            ).map((tab) => {
              const active = intent === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                  onPress={() => setIntent(tab.key)}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {intent === 'flats' && (
            <View style={styles.searchBody}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.areaPillsRow}
              >
                <Pressable
                  style={[styles.areaPill, selectedLocality === '' && styles.areaPillActive]}
                  onPress={() => setSelectedLocality('')}
                >
                  <Text
                    style={[
                      styles.areaPillText,
                      selectedLocality === '' && styles.areaPillTextActive,
                    ]}
                  >
                    All Areas
                  </Text>
                </Pressable>
                {NEIGHBOURHOODS.map((loc) => {
                  const active = selectedLocality === loc.slug;
                  return (
                    <Pressable
                      key={loc.slug}
                      style={[styles.areaPill, active && styles.areaPillActive]}
                      onPress={() => setSelectedLocality(active ? '' : loc.slug)}
                    >
                      <Text style={[styles.areaPillText, active && styles.areaPillTextActive]}>
                        {loc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.inputRow}>
                <Ionicons name="search" size={17} color={bhkColors.textSecondary} />
                <TextInput
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Landmark, sector, or describe what you need..."
                  placeholderTextColor={bhkColors.textSecondary}
                  returnKeyType="search"
                  onSubmitEditing={openFilterSearch}
                />
              </View>

              <View style={styles.filterChipsWrap}>
                {BHK_OPTIONS.map((opt) => {
                  const active = selectedBhk === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => setSelectedBhk(active ? '' : opt.value)}
                    >
                      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  style={[styles.filterChip, under25k && styles.filterChipActive]}
                  onPress={() => setUnder25k((v) => !v)}
                >
                  <Text style={[styles.filterChipText, under25k && styles.filterChipTextActive]}>
                    ≤ ₹25k Flat
                  </Text>
                </Pressable>
              </View>

              <View style={styles.ctaRow}>
                <Pressable style={styles.searchBtn} onPress={openFilterSearch}>
                  <Text style={styles.ctaBtnText}>Search Flats</Text>
                </Pressable>
                <Pressable style={styles.aiBtn} onPress={openAiSearch}>
                  <Text style={styles.ctaBtnText}>AI Match</Text>
                </Pressable>
              </View>
            </View>
          )}

          {intent === 'flatmates' && (
            <View style={styles.searchBody}>
              <Text style={styles.intentTitle}>Gender-Safe &amp; Habit Matched Flatmates</Text>
              <Text style={styles.intentDesc}>
                Filter verified Navi Mumbai roommates by sleep schedule, cleanliness, food habits,
                and college proximity.
              </Text>
              <View style={styles.ctaRow}>
                <Pressable
                  style={styles.searchBtn}
                  onPress={() => router.push('/(tabs)/matches')}
                >
                  <Text style={styles.ctaBtnText}>Browse Matches</Text>
                </Pressable>
                <Pressable
                  style={styles.aiBtn}
                  onPress={() => router.push(user ? '/(tabs)/profile' : '/auth')}
                >
                  <Text style={styles.ctaBtnText}>{user ? 'Edit Habits' : 'Set Habits'}</Text>
                </Pressable>
              </View>
            </View>
          )}

          {intent === 'owner' && (
            <View style={styles.searchBody}>
              <Text style={styles.intentTitle}>Post Your Property With Zero Commission</Text>
              <Text style={styles.intentDesc}>
                Add photos, set shared rent &amp; utilities transparently, and chat directly with
                verified seekers.
              </Text>
              <Pressable style={styles.searchBtn} onPress={openOwnerFlow}>
                <Text style={styles.ctaBtnText}>
                  {user?.role === 'owner' || user?.role === 'admin'
                    ? 'Open Owner Dashboard'
                    : 'Sign In as Flat Owner'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* 3. Real Photo Browse-by-Setup Strip */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionRowTitle}>Browse by home type</Text>
          <Pressable onPress={() => router.push('/flats')}>
            <Text style={styles.seeAllText}>All flats</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.horizontalRow}>
            {HOME_CATEGORIES.map((cat) => (
              <Pressable
                key={cat.title}
                style={styles.catCard}
                onPress={() =>
                  router.push(
                    cat.bhk
                      ? { pathname: '/flats', params: { bhk_type: cat.bhk } }
                      : '/flats'
                  )
                }
              >
                <Image source={cat.image} style={styles.catImg} />
                <View style={styles.catBody}>
                  <Text style={styles.catTitle}>{cat.title}</Text>
                  <Text style={styles.catSub}>{cat.sub}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {/* 4. Clean Split Cards for Flatmates & Direct Owner Listing */}
        <View style={styles.splitRow}>
          <Pressable style={styles.splitCard} onPress={() => router.push('/(tabs)/matches')}>
            <View style={styles.splitCopy}>
              <Text style={styles.splitTitle}>Looking for a flatmate?</Text>
              <Text style={styles.splitSub}>
                Habit-scored, gender-safe roommate matches near your college or office.
              </Text>
            </View>
            <Text style={styles.splitLinkNavy}>Matches →</Text>
          </Pressable>

          <Pressable style={styles.splitCard} onPress={openOwnerFlow}>
            <View style={styles.splitCopy}>
              <Text style={styles.splitTitle}>Have a vacant room or flat?</Text>
              <Text style={styles.splitSub}>
                List directly with transparent rent split and zero brokerage.
              </Text>
            </View>
            <Text style={styles.splitLinkOrange}>List Flat →</Text>
          </Pressable>
        </View>

        {/* 5. Explore Navi Mumbai Neighbourhoods */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionRowTitle}>Explore neighbourhoods</Text>
          <Pressable onPress={() => router.push('/flats')}>
            <Text style={styles.seeAllText}>View all</Text>
          </Pressable>
        </View>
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

        {/* 6. Recently Confirmed Verified Flats */}
        {featured.length > 0 && (
          <>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionRowTitle}>Recently confirmed homes</Text>
              <Pressable onPress={() => router.push('/flats')}>
                <Text style={styles.seeAllText}>See all</Text>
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
                            <Text style={styles.verifiedTagText}>Verified</Text>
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
  container: { padding: 16, paddingBottom: 34 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  logoImg: { width: 96, height: 29 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  cityPillText: { color: bhkColors.textPrimary, fontSize: 12, fontWeight: '700' },
  profileChip: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: bhkColors.primary,
    marginBottom: 4,
  },
  title: {
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '800',
    color: bhkColors.textPrimary,
    marginBottom: 14,
  },
  searchShell: {
    backgroundColor: bhkColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: bhkColors.border,
    overflow: 'hidden',
    shadowColor: '#0F2442',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: bhkColors.surfaceCard,
    borderBottomWidth: 1,
    borderBottomColor: bhkColors.border,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: {
    backgroundColor: bhkColors.surface,
    borderBottomColor: bhkColors.primary,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: bhkColors.textSecondary,
  },
  tabTextActive: {
    color: bhkColors.textPrimary,
    fontWeight: '700',
  },
  searchBody: {
    padding: 14,
    gap: 11,
  },
  areaPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  areaPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: bhkColors.border,
    backgroundColor: bhkColors.surfaceCard,
  },
  areaPillActive: {
    backgroundColor: bhkColors.textPrimary,
    borderColor: bhkColors.textPrimary,
  },
  areaPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: bhkColors.textSecondary,
  },
  areaPillTextActive: {
    color: bhkColors.onPrimary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: bhkColors.textPrimary,
    paddingVertical: 0,
  },
  filterChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  filterChip: {
    borderWidth: 1,
    borderColor: bhkColors.border,
    backgroundColor: bhkColors.surface,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  filterChipActive: {
    backgroundColor: bhkColors.primary,
    borderColor: bhkColors.primary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: bhkColors.textPrimary,
  },
  filterChipTextActive: {
    color: bhkColors.onPrimary,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 9,
  },
  searchBtn: {
    flex: 1.25,
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  aiBtn: {
    flex: 1,
    backgroundColor: bhkColors.textPrimary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ctaBtnText: {
    color: bhkColors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  intentTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: bhkColors.textPrimary,
  },
  intentDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: bhkColors.textSecondary,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 22,
    marginBottom: 10,
  },
  sectionRowTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: bhkColors.textPrimary,
  },
  seeAllText: { fontSize: 12, fontWeight: '700', color: bhkColors.primary },
  horizontalRow: { flexDirection: 'row', gap: 11 },
  catCard: {
    width: 196,
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  catImg: {
    width: '100%',
    height: 112,
    backgroundColor: bhkColors.surfaceMuted,
  },
  catBody: { padding: 10, gap: 2 },
  catTitle: { fontSize: 13, fontWeight: '700', color: bhkColors.textPrimary },
  catSub: { fontSize: 11, color: bhkColors.textSecondary },
  splitRow: {
    marginTop: 18,
    gap: 10,
  },
  splitCard: {
    backgroundColor: bhkColors.surfaceCard,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  splitCopy: { flex: 1, gap: 3 },
  splitTitle: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  splitSub: { fontSize: 12, lineHeight: 17, color: bhkColors.textSecondary },
  splitLinkNavy: { fontSize: 12, fontWeight: '700', color: bhkColors.textPrimary },
  splitLinkOrange: { fontSize: 12, fontWeight: '700', color: bhkColors.primary },
  localityCard: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 10,
    width: 148,
    overflow: 'hidden',
  },
  localityImg: {
    width: '100%',
    height: 88,
    backgroundColor: bhkColors.surfaceMuted,
  },
  localityBody: {
    padding: 9,
  },
  localityName: { fontSize: 13, fontWeight: '700', color: bhkColors.textPrimary },
  localityHint: { fontSize: 11, color: bhkColors.textSecondary, marginTop: 2 },
  featuredCard: {
    width: 224,
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  featuredMedia: {
    height: 118,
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
    borderRadius: 5,
  },
  verifiedTagText: { fontSize: 10, fontWeight: '700', color: bhkColors.verifiedText },
  featuredBody: { padding: 10, gap: 3 },
  featuredTitle: { fontSize: 13, fontWeight: '700', color: bhkColors.textPrimary },
  featuredPrice: { fontSize: 14, fontWeight: '700', color: bhkColors.primary },
  featuredMeta: { fontSize: 11, color: bhkColors.textSecondary },
});
