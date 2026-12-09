import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { discoverFlatmates, type SeekerCard } from '../../src/api/flatmates';
import {
  fetchProperties,
  formatBhkLabel,
  formatFurnishingLabel,
  formatINR,
  type PropertyItem,
} from '../../src/api/properties';
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

type HomeIntent = 'flats' | 'flatmates' | 'owner';

const NEIGHBOURHOODS = [
  { slug: 'nerul', name: 'Nerul', hint: 'Terna & Station', image: require('../../assets/localities/nerul.jpg') },
  { slug: 'seawoods', name: 'Seawoods', hint: 'Grand Central', image: require('../../assets/localities/seawoods.jpg') },
  { slug: 'kharghar', name: 'Kharghar', hint: 'Metro & NIFT', image: require('../../assets/localities/kharghar.jpg') },
  { slug: 'cbd-belapur', name: 'Belapur', hint: 'CBD & Station', image: require('../../assets/localities/cbd-belapur.jpg') },
  { slug: 'vashi', name: 'Vashi', hint: 'Sector 17 Hub', image: require('../../assets/localities/vashi.jpg') },
  { slug: 'sanpada', name: 'Sanpada', hint: 'Palm Beach', image: require('../../assets/localities/sanpada.jpg') },
  { slug: 'juinagar', name: 'Juinagar', hint: 'DY Patil Area', image: require('../../assets/localities/juinagar.jpg') },
];

const PREVIEW_FLATMATES = [
  {
    id: 'preview-1',
    name: 'Rohan Kulkarni',
    subtitle: 'SDE • Looking in Seawoods / Nerul',
    score: 94,
    summary: 'Early riser, non-smoker, prefers quiet weeknights and a shared evening cook.',
    budget: 'Budget ≤ ₹16,000',
  },
  {
    id: 'preview-2',
    name: 'Ananya Deshmukh',
    subtitle: 'NMIMS Architecture • Kharghar',
    score: 91,
    summary: 'Vegetarian, tidy common spaces, looking for a sunlit room in a 2 BHK.',
    budget: '₹13,500/mo share',
  },
];

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [intent, setIntent] = useState<HomeIntent>('flats');
  const [selectedLocality, setSelectedLocality] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBhk, setSelectedBhk] = useState('');
  const [selectedFurnishing, setSelectedFurnishing] = useState('');
  const [under20k, setUnder20k] = useState(false);
  const [featured, setFeatured] = useState<PropertyItem[]>([]);
  const [liveMatches, setLiveMatches] = useState<SeekerCard[] | null>(null);

  useEffect(() => {
    fetchProperties()
      .then((res) => setFeatured(res.results.slice(0, 4)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user && (user.role === 'seeker' || user.role === 'admin')) {
      discoverFlatmates()
        .then((res) => setLiveMatches(res.results.slice(0, 2)))
        .catch(() => setLiveMatches([]));
    } else {
      setLiveMatches(null);
    }
  }, [user]);

  const openFilterSearch = () => {
    const params: Record<string, string> = {};
    if (selectedLocality) params.locality = selectedLocality;
    if (selectedBhk) params.bhk_type = selectedBhk;
    if (under20k) params.max_rent = '20000';
    if (searchQuery.trim()) params.q = searchQuery.trim();
    router.push({ pathname: '/flats', params });
  };

  const openAiSearch = () => {
    const fallbackPrompt = [
      selectedBhk ? `${selectedBhk.toUpperCase()} flat` : '2BHK flat',
      selectedLocality ? `in ${selectedLocality.replace('-', ' ')}` : 'in Nerul or Seawoods',
      under20k ? 'under ₹20000 total' : 'budget ₹10000 per person',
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
        {/* Top App Bar */}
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

        {/* 1. Navi Mumbai Aerial Hero + Floating Search Card */}
        <View style={styles.heroBanner}>
          <Image
            source={require('../../assets/navi-mumbai-hero.jpg')}
            style={styles.heroImg}
            resizeMode="cover"
          />
          <View style={styles.heroScrim} />
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>
              Find your space.{'\n'}Feel your place.
            </Text>
            <Text style={styles.heroSub}>
              Verified owner homes and habit-matched flatmates across Navi Mumbai — with true
              all-in monthly costs upfront.
            </Text>
          </View>
        </View>

        <View style={styles.searchCard}>
          <View style={styles.tabsRow}>
            {(
              [
                { key: 'flats', label: 'Find Flats' },
                { key: 'flatmates', label: 'Find Flatmates' },
                { key: 'owner', label: 'List Your Flat' },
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
                <Ionicons name="search" size={16} color={bhkColors.textSecondary} />
                <TextInput
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Try '2BHK near DY Patil Nerul under ₹18k'"
                  placeholderTextColor={bhkColors.textSecondary}
                  returnKeyType="search"
                  onSubmitEditing={openFilterSearch}
                />
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.areaPillsRow}
              >
                <Pressable
                  style={[styles.popChip, selectedBhk === '2bhk' && styles.popChipActive]}
                  onPress={() => setSelectedBhk((p) => (p === '2bhk' ? '' : '2bhk'))}
                >
                  <Text
                    style={[styles.popChipText, selectedBhk === '2bhk' && styles.popChipTextActive]}
                  >
                    2 BHK
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.popChip, selectedBhk === '1bhk' && styles.popChipActive]}
                  onPress={() => setSelectedBhk((p) => (p === '1bhk' ? '' : '1bhk'))}
                >
                  <Text
                    style={[styles.popChipText, selectedBhk === '1bhk' && styles.popChipTextActive]}
                  >
                    1 BHK
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.popChip,
                    selectedFurnishing === 'fully_furnished' && styles.popChipActive,
                  ]}
                  onPress={() =>
                    setSelectedFurnishing((p) =>
                      p === 'fully_furnished' ? '' : 'fully_furnished'
                    )
                  }
                >
                  <Text
                    style={[
                      styles.popChipText,
                      selectedFurnishing === 'fully_furnished' && styles.popChipTextActive,
                    ]}
                  >
                    Fully Furnished
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.popChip, under20k && styles.popChipActive]}
                  onPress={() => setUnder20k((v) => !v)}
                >
                  <Text style={[styles.popChipText, under20k && styles.popChipTextActive]}>
                    Under ₹20,000
                  </Text>
                </Pressable>
              </ScrollView>

              <View style={styles.ctaRow}>
                <Pressable style={styles.aiOutlineBtn} onPress={openAiSearch}>
                  <Text style={styles.aiOutlineText}>Ask AI</Text>
                </Pressable>
                <Pressable style={styles.searchBtn} onPress={openFilterSearch}>
                  <Text style={styles.ctaBtnText}>Search Flats</Text>
                </Pressable>
              </View>
            </View>
          )}

          {intent === 'flatmates' && (
            <View style={styles.searchBody}>
              <Text style={styles.intentTitle}>Gender-Safe, Habit-Matched Flatmates</Text>
              <Text style={styles.intentDesc}>
                Profiles scored on sleep schedule, cleanliness, dietary habits, and budget.
              </Text>
              <View style={styles.ctaRow}>
                <Pressable
                  style={styles.aiOutlineBtn}
                  onPress={() => router.push(user ? '/(tabs)/profile' : '/auth')}
                >
                  <Text style={styles.aiOutlineText}>
                    {user ? 'Edit Habits' : 'Set Habits'}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.searchBtn}
                  onPress={() => router.push('/(tabs)/matches')}
                >
                  <Text style={styles.ctaBtnText}>Browse Matches</Text>
                </Pressable>
              </View>
            </View>
          )}

          {intent === 'owner' && (
            <View style={styles.searchBody}>
              <Text style={styles.intentTitle}>Post Your Property With 0% Brokerage</Text>
              <Text style={styles.intentDesc}>
                Add photos, publish transparent monthly splits, and chat directly with seekers.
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

        {/* 2. Verified Zero-Brokerage Flats */}
        <View style={styles.sectionRow}>
          <View style={styles.sectionHeadCopy}>
            <Text style={styles.sectionRowTitle}>Verified zero-brokerage flats</Text>
            <Text style={styles.sectionRowSub}>
              Rent, Wi-Fi, and maid split calculated per person.
            </Text>
          </View>
          <Pressable onPress={() => router.push('/flats')}>
            <Text style={styles.seeAllText}>View all</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.horizontalRow}>
            {featured.map((item, idx) => {
              const primary = item.images.find((i) => i.is_primary) || item.images[0];
              const fallback =
                idx % 2 === 0
                  ? require('../../assets/hero-living.jpg')
                  : require('../../assets/hero-bedroom.jpg');
              return (
                <Pressable
                  key={item.id}
                  style={styles.featuredCard}
                  onPress={() => router.push(`/flats/${item.id}`)}
                >
                  <Image
                    source={primary ? { uri: primary.image_url } : fallback}
                    style={styles.featuredImg}
                  />
                  <View style={styles.featuredBody}>
                    <View style={styles.featuredMetaTop}>
                      <View style={styles.zeroBadge}>
                        <Text style={styles.zeroBadgeText}>0% Brokerage</Text>
                      </View>
                      <Text style={styles.featuredLoc}>{item.locality.name}</Text>
                    </View>
                    <Text style={styles.featuredTitle} numberOfLines={1}>
                      {formatBhkLabel(item.bhk_type)} in {item.locality.name}
                    </Text>
                    <Text style={styles.featuredMeta} numberOfLines={1}>
                      {formatFurnishingLabel(item.furnishing_status)} •{' '}
                      {item.nearby_landmark || item.display_address}
                    </Text>
                    <View style={styles.featuredPriceRow}>
                      <Text style={styles.featuredPrice}>
                        {formatINR(item.cost_summary.monthly_rent_share)}/mo
                      </Text>
                      <Text style={styles.featuredAllIn}>
                        All-in {formatINR(item.cost_summary.total_estimated_monthly_per_person)}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {/* 3. Habit-Matched Flatmates */}
        <View style={styles.sectionRow}>
          <View style={styles.sectionHeadCopy}>
            <Text style={styles.sectionRowTitle}>Habit-matched flatmates</Text>
            <Text style={styles.sectionRowSub}>
              Gender-safe profiles scored on sleep, food, and tidy habits.
            </Text>
          </View>
          <Pressable onPress={() => router.push('/(tabs)/matches')}>
            <Text style={styles.seeAllText}>Matches</Text>
          </Pressable>
        </View>

        <View style={styles.mateStack}>
          {liveMatches !== null ? (
            liveMatches.length > 0 ? (
              liveMatches.map((mate) => (
                <Pressable
                  key={mate.id}
                  style={styles.mateCard}
                  onPress={() => router.push('/(tabs)/matches')}
                >
                  <View style={styles.mateTop}>
                    <View style={styles.matePerson}>
                      {mate.avatar_url ? (
                        <Image source={{ uri: mate.avatar_url }} style={styles.mateAvatar} />
                      ) : (
                        <View style={styles.mateInitials}>
                          <Text style={styles.mateInitialsText}>
                            {getInitials(mate.full_name)}
                          </Text>
                        </View>
                      )}
                      <View style={styles.mateNameWrap}>
                        <Text style={styles.mateName}>{mate.full_name}</Text>
                        <Text style={styles.mateSub} numberOfLines={1}>
                          {mate.occupation || 'Verified Seeker'}
                          {mate.preferred_localities.length > 0
                            ? ` • ${mate.preferred_localities.slice(0, 2).join(', ')}`
                            : ''}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.matchPill}>
                      <Text style={styles.matchPillText}>
                        {Math.round(mate.compatibility.score)}% match
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.mateBio} numberOfLines={2}>
                    {mate.bio ||
                      mate.compatibility.why_you_match[0] ||
                      mate.lifestyle_tags.slice(0, 3).join(' • ') ||
                      'Verified lifestyle profile ready to match.'}
                  </Text>
                  <View style={styles.mateFoot}>
                    <Text style={styles.mateBudget}>
                      {mate.monthly_budget_max
                        ? `Budget ≤ ${formatINR(mate.monthly_budget_max)}`
                        : 'Flexible budget'}
                    </Text>
                    <Text style={styles.sayHelloText}>Say hello</Text>
                  </View>
                </Pressable>
              ))
            ) : (
              <Pressable
                style={styles.mateCard}
                onPress={() => router.push('/(tabs)/profile')}
              >
                <Text style={styles.mateName}>Unlock personalized flatmate matches</Text>
                <Text style={styles.mateBio}>
                  Set your sleep, cleanliness, and food habits in your profile to get matched.
                </Text>
              </Pressable>
            )
          ) : (
            PREVIEW_FLATMATES.map((mate) => (
              <Pressable
                key={mate.id}
                style={styles.mateCard}
                onPress={() => router.push('/(tabs)/matches')}
              >
                <View style={styles.mateTop}>
                  <View style={styles.matePerson}>
                    <View style={styles.mateInitials}>
                      <Text style={styles.mateInitialsText}>{getInitials(mate.name)}</Text>
                    </View>
                    <View style={styles.mateNameWrap}>
                      <Text style={styles.mateName}>{mate.name}</Text>
                      <Text style={styles.mateSub} numberOfLines={1}>
                        {mate.subtitle}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.matchPill}>
                    <Text style={styles.matchPillText}>{mate.score}% match</Text>
                  </View>
                </View>
                <Text style={styles.mateBio} numberOfLines={2}>
                  {mate.summary}
                </Text>
                <View style={styles.mateFoot}>
                  <Text style={styles.mateBudget}>{mate.budget}</Text>
                  <Text style={styles.sayHelloText}>Say hello</Text>
                </View>
              </Pressable>
            ))
          )}
        </View>

        {/* 4. Explore Neighbourhoods */}
        <View style={styles.sectionRow}>
          <View style={styles.sectionHeadCopy}>
            <Text style={styles.sectionRowTitle}>Explore Navi Mumbai neighbourhoods</Text>
          </View>
          <Pressable onPress={() => router.push('/flats')}>
            <Text style={styles.seeAllText}>All areas</Text>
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

        {/* 5. Deep Navy Bottom Value Banner */}
        <Pressable style={styles.bottomBanner} onPress={() => router.push('/flats')}>
          <Text style={styles.bottomBannerTitle}>
            Save a full month&apos;s brokerage, every time.
          </Text>
          <Text style={styles.bottomBannerSub}>
            Every BHK home splits rent, deposit, Wi-Fi, electricity, and maid share per person
            before you even message the owner.
          </Text>
          <View style={styles.bottomBannerBtn}>
            <Text style={styles.ctaBtnText}>Explore Verified Homes →</Text>
          </View>
        </Pressable>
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
    marginBottom: 12,
  },
  logoImg: { width: 92, height: 28 },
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
  heroBanner: {
    height: 218,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0F2442',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingBottom: 24,
  },
  heroImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(11, 23, 41, 0.56)',
  },
  heroCopy: {
    gap: 6,
    maxWidth: 280,
  },
  heroTitle: {
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroSub: {
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255, 255, 255, 0.88)',
  },
  searchCard: {
    marginTop: -26,
    marginHorizontal: 6,
    backgroundColor: bhkColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 12,
    gap: 11,
    shadowColor: '#0F2442',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: bhkColors.surfaceCard,
    borderRadius: 9,
    padding: 3,
    gap: 3,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 7,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: bhkColors.surface,
    shadowColor: '#0F2442',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tabText: { fontSize: 12, fontWeight: '600', color: bhkColors.textSecondary },
  tabTextActive: { color: bhkColors.textPrimary, fontWeight: '700' },
  searchBody: { gap: 10 },
  areaPillsRow: { flexDirection: 'row', gap: 6 },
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
  areaPillText: { fontSize: 11, fontWeight: '600', color: bhkColors.textSecondary },
  areaPillTextActive: { color: bhkColors.onPrimary },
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
  popChip: {
    borderWidth: 1,
    borderColor: bhkColors.border,
    backgroundColor: bhkColors.surface,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  popChipActive: {
    backgroundColor: bhkColors.primarySoft,
    borderColor: bhkColors.primary,
  },
  popChipText: { fontSize: 11, fontWeight: '600', color: bhkColors.textSecondary },
  popChipTextActive: { color: bhkColors.primary },
  ctaRow: { flexDirection: 'row', gap: 8 },
  aiOutlineBtn: {
    flex: 0.75,
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  aiOutlineText: { color: bhkColors.textPrimary, fontSize: 13, fontWeight: '700' },
  searchBtn: {
    flex: 1.35,
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  ctaBtnText: { color: bhkColors.onPrimary, fontSize: 13, fontWeight: '700' },
  intentTitle: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  intentDesc: { fontSize: 12, lineHeight: 18, color: bhkColors.textSecondary },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 10,
    marginTop: 22,
    marginBottom: 10,
  },
  sectionHeadCopy: { flex: 1, gap: 2 },
  sectionRowTitle: { fontSize: 16, fontWeight: '700', color: bhkColors.textPrimary },
  sectionRowSub: { fontSize: 12, color: bhkColors.textSecondary },
  seeAllText: { fontSize: 12, fontWeight: '700', color: bhkColors.primary },
  horizontalRow: { flexDirection: 'row', gap: 11 },
  featuredCard: {
    width: 232,
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  featuredImg: { width: '100%', height: 132, backgroundColor: bhkColors.surfaceMuted },
  featuredBody: { padding: 12, gap: 4 },
  featuredMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  zeroBadge: {
    backgroundColor: bhkColors.verifiedBg,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  zeroBadgeText: { fontSize: 10, fontWeight: '700', color: bhkColors.verifiedText },
  featuredLoc: { fontSize: 11, color: bhkColors.textSecondary },
  featuredTitle: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  featuredMeta: { fontSize: 11, color: bhkColors.textSecondary },
  featuredPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: bhkColors.border,
    paddingTop: 8,
    marginTop: 4,
  },
  featuredPrice: { fontSize: 15, fontWeight: '700', color: bhkColors.primary },
  featuredAllIn: { fontSize: 11, color: bhkColors.textSecondary },
  mateStack: { gap: 10 },
  mateCard: {
    backgroundColor: bhkColors.surface,
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 14,
    padding: 13,
    gap: 8,
  },
  mateTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  matePerson: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  mateAvatar: { width: 34, height: 34, borderRadius: 17 },
  mateInitials: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: bhkColors.calloutMatch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mateInitialsText: { fontSize: 12, fontWeight: '700', color: bhkColors.textPrimary },
  mateNameWrap: { flex: 1 },
  mateName: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  mateSub: { fontSize: 11, color: bhkColors.textSecondary },
  matchPill: {
    backgroundColor: bhkColors.verifiedBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  matchPillText: { fontSize: 11, fontWeight: '700', color: bhkColors.verifiedText },
  mateBio: { fontSize: 12, lineHeight: 17, color: bhkColors.textSecondary },
  mateFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: bhkColors.border,
    paddingTop: 8,
  },
  mateBudget: { fontSize: 11, color: bhkColors.textSecondary },
  sayHelloText: { fontSize: 12, fontWeight: '700', color: bhkColors.primary },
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
  localityBody: { padding: 9 },
  localityName: { fontSize: 13, fontWeight: '700', color: bhkColors.textPrimary },
  localityHint: { fontSize: 11, color: bhkColors.textSecondary, marginTop: 2 },
  bottomBanner: {
    marginTop: 24,
    backgroundColor: '#0F2442',
    borderRadius: 14,
    padding: 18,
    gap: 8,
  },
  bottomBannerTitle: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  bottomBannerSub: { fontSize: 12, lineHeight: 18, color: 'rgba(255,255,255,0.8)' },
  bottomBannerBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: bhkColors.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
});
