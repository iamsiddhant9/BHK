import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchProperties,
  formatBhkLabel,
  formatFurnishingLabel,
  formatINR,
  type PropertyItem,
} from '../../src/api/properties';
import {
  isIntroFinished,
  subscribeIntroFinished,
} from '../../src/components/BrandIntroOverlay';
import { BudgetSlider } from '../../src/components/BudgetSlider';
import { useAuth } from '../../src/context/AuthContext';
import { bhkColors } from '../../src/theme/tokens';

const HERO_HEADLINE = 'Find your space.\nFeel your place.';
let heroTypedOnce = false;

const HERO_FEATURE_SLIDES = [
  {
    id: 'verified',
    label: 'Verified',
    eyebrow: '01 · VERIFIED FLATS & PGS',
    headline: 'Real room photos & video tours',
    description:
      'Owner-checked flats and PGs across Kharghar, Seawoods, Nerul, and Vashi with real walkthrough videos.',
    highlights: ['Video Tours', 'Females Only', 'Zero Spam'],
  },
  {
    id: 'costs',
    label: 'Cost Split',
    eyebrow: '02 · PER-PERSON COST SPLIT',
    headline: 'Every rupee broken down upfront',
    description:
      'Rent, security deposit, brokerage, Wi-Fi, and electricity split clearly per roommate before you visit.',
    highlights: ['Rent Share', 'Deposit & Brokerage', 'Utilities'],
  },
  {
    id: 'flatmates',
    label: 'Habit Match',
    eyebrow: '03 · GENDER-SAFE FLATMATES',
    headline: 'Match on lifestyle, not guesswork',
    description:
      'Females-safe and habit-scored roommate discovery across sleep schedule, food habits, and cleanliness.',
    highlights: ['Gender-Safe', 'Sleep & Food', 'Cleanliness'],
  },
  {
    id: 'ai',
    label: 'AI & Chat',
    eyebrow: '04 · AI HUNTER & SQUAD CHAT',
    headline: 'Search naturally & team up faster',
    description:
      'Describe what you need in plain English with AI Flat Hunter and chat directly with verified owners.',
    highlights: ['AI Flat Hunter', 'Group Shortlist', 'Direct Chat'],
  },
];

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

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [intent, setIntent] = useState<HomeIntent>('flats');
  const [selectedLocality, setSelectedLocality] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBhk, setSelectedBhk] = useState('');
  const [femalesOnly, setFemalesOnly] = useState(false);
  const [maxBudget, setMaxBudget] = useState<number | null>(null);
  const [featured, setFeatured] = useState<PropertyItem[]>([]);
  const [introReady, setIntroReady] = useState(isIntroFinished);
  const [typedHeadline, setTypedHeadline] = useState(heroTypedOnce ? HERO_HEADLINE : '');
  const [isTyping, setIsTyping] = useState(false);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [sliderWidth, setSliderWidth] = useState(0);
  const sliderRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlideIdx((prev) => {
        const next = (prev + 1) % HERO_FEATURE_SLIDES.length;
        if (sliderWidth > 0) {
          sliderRef.current?.scrollTo({ x: next * sliderWidth, animated: true });
        }
        return next;
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [sliderWidth]);

  const selectSlide = (idx: number) => {
    setActiveSlideIdx(idx);
    if (sliderWidth > 0) {
      sliderRef.current?.scrollTo({ x: idx * sliderWidth, animated: true });
    }
  };

  useEffect(() => {
    if (introReady) return;
    return subscribeIntroFinished(() => setIntroReady(true));
  }, [introReady]);

  useEffect(() => {
    if (!introReady || heroTypedOnce) return;
    setIsTyping(true);
    let idx = 0;
    const timer = setInterval(() => {
      idx += 1;
      setTypedHeadline(HERO_HEADLINE.slice(0, idx));
      if (idx >= HERO_HEADLINE.length) {
        clearInterval(timer);
        heroTypedOnce = true;
        setIsTyping(false);
      }
    }, 38);
    return () => clearInterval(timer);
  }, [introReady]);

  useEffect(() => {
    fetchProperties()
      .then((res) => setFeatured(res.results.slice(0, 4)))
      .catch(() => {});
  }, []);

  const openFilterSearch = () => {
    const params: Record<string, string> = {};
    if (selectedLocality) params.locality = selectedLocality;
    if (selectedBhk) params.bhk_type = selectedBhk;
    if (femalesOnly) params.preferred_gender = 'female';
    if (maxBudget !== null && maxBudget < 100000) params.max_rent = String(maxBudget);
    if (searchQuery.trim()) params.q = searchQuery.trim();
    router.push({ pathname: '/flats', params });
  };

  const openAiSearch = () => {
    const fallbackPrompt = [
      selectedBhk === 'pg' ? 'PG' : selectedBhk ? `${selectedBhk.toUpperCase()} flat` : '2BHK flat',
      selectedLocality ? `in ${selectedLocality.replace('-', ' ')}` : 'in Nerul or Seawoods',
      maxBudget !== null && maxBudget < 100000
        ? `under ₹${maxBudget}`
        : 'budget ₹10000 per person',
      femalesOnly ? 'for females only' : '',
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
            accessibilityLabel="findmeflats."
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

        {/* 1. Editorial Feature Slider Hero (No Hero Images) + Floating Search Card */}
        <View style={styles.heroBanner}>
          <View style={styles.heroCopy}>
            <View style={styles.heroFeaturePill}>
              <View style={styles.heroFeatureDot} />
              <Text style={styles.heroFeaturePillText}>Navi Mumbai · Flats, PGs &amp; Flatmates</Text>
            </View>
            <Text style={styles.heroTitle}>
              {typedHeadline}
              {isTyping ? <Text style={{ color: bhkColors.primary }}>|</Text> : null}
            </Text>
          </View>

          <View
            style={styles.heroSliderCard}
            onLayout={(e) => {
              const w = Math.floor(e.nativeEvent.layout.width);
              if (w > 0 && w !== sliderWidth) setSliderWidth(w);
            }}
          >
            <ScrollView
              ref={sliderRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => {
                if (sliderWidth > 0) {
                  const next = Math.round(e.nativeEvent.contentOffset.x / sliderWidth);
                  if (next >= 0 && next < HERO_FEATURE_SLIDES.length) {
                    setActiveSlideIdx(next);
                  }
                }
              }}
            >
              {HERO_FEATURE_SLIDES.map((slide) => (
                <View
                  key={slide.id}
                  style={[styles.heroSlidePanel, sliderWidth ? { width: sliderWidth } : null]}
                >
                  <Text style={styles.heroSlideEyebrow}>{slide.eyebrow}</Text>
                  <Text style={styles.heroSlideHeadline}>{slide.headline}</Text>
                  <Text style={styles.heroSub}>{slide.description}</Text>
                  <View style={styles.heroSlideTags}>
                    {slide.highlights.map((tag) => (
                      <View key={tag} style={styles.heroSlideTag}>
                        <Text style={styles.heroSlideTagText}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>

            <View style={styles.heroSlideNav}>
              {HERO_FEATURE_SLIDES.map((slide, idx) => {
                const selected = idx === activeSlideIdx;
                return (
                  <Pressable
                    key={slide.id}
                    onPress={() => selectSlide(idx)}
                    style={[styles.heroSlidePill, selected && styles.heroSlidePillActive]}
                  >
                    <Text
                      style={[
                        styles.heroSlidePillText,
                        selected && styles.heroSlidePillTextActive,
                      ]}
                    >
                      {slide.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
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

              <View style={styles.bhkSegment}>
                {[
                  { value: '', label: 'Any' },
                  { value: 'pg', label: 'PG' },
                  { value: '1bhk', label: '1BHK' },
                  { value: '2bhk', label: '2BHK' },
                  { value: '3bhk', label: '3BHK' },
                ].map((opt) => {
                  const active = selectedBhk === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      style={[styles.bhkSegBtn, active && styles.bhkSegBtnActive]}
                      onPress={() => setSelectedBhk(opt.value)}
                    >
                      <Text style={[styles.bhkSegText, active && styles.bhkSegTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <BudgetSlider value={maxBudget} onChange={setMaxBudget} compact />

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  style={[styles.areaPill, femalesOnly && styles.areaPillActive]}
                  onPress={() => setFemalesOnly((prev) => !prev)}
                >
                  <Text style={[styles.areaPillText, femalesOnly && styles.areaPillTextActive]}>
                    Females only
                  </Text>
                </Pressable>
              </View>

              <View style={styles.ctaRow}>
                <Pressable style={styles.aiOutlineBtn} onPress={openAiSearch}>
                  <Text style={styles.aiOutlineText}>Ask AI</Text>
                </Pressable>
                <Pressable style={styles.searchBtn} onPress={openFilterSearch}>
                  <Text style={styles.ctaBtnText}>Search Flats</Text>
                </Pressable>
              </View>

              <Pressable style={styles.browseAllInline} onPress={() => router.push('/flats')}>
                <Text style={styles.browseAllInlineText}>View all verified flats →</Text>
              </Pressable>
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

        {/* 2. Spacious Verified Homes */}
        <View style={styles.sectionRow}>
          <View style={styles.sectionHeadCopy}>
            <Text style={styles.sectionRowTitle}>Verified homes in Navi Mumbai</Text>
            <Text style={styles.sectionRowSub}>
              Direct from owners, all-in costs split upfront
            </Text>
          </View>
          <Pressable onPress={() => router.push('/flats')}>
            <Text style={styles.seeAllText}>View all flats →</Text>
          </Pressable>
        </View>

        {featured.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.spaciousRow}>
              {featured.map((item, idx) => {
                const primary = item.images.find((i) => i.is_primary) || item.images[0];
                const fallback =
                  idx % 2 === 0
                    ? require('../../assets/hero-living.jpg')
                    : require('../../assets/hero-bedroom.jpg');
                return (
                  <Pressable
                    key={item.id}
                    style={styles.spaciousFlatCard}
                    onPress={() => router.push(`/flats/${item.id}`)}
                  >
                    <Image
                      source={primary ? { uri: primary.image_url } : fallback}
                      style={styles.spaciousFlatImg}
                    />
                    <View style={styles.spaciousFlatBody}>
                      <View style={styles.spaciousFlatTop}>
                        <Text style={styles.spaciousFlatTitle} numberOfLines={1}>
                          {formatBhkLabel(item.bhk_type)} in {item.locality.name}
                        </Text>
                        <Text style={styles.spaciousFlatPrice}>
                          {formatINR(item.cost_summary.monthly_rent_share)}/mo
                        </Text>
                      </View>
                      <Text style={styles.spaciousFlatSub} numberOfLines={1}>
                        {formatFurnishingLabel(item.furnishing_status)} ·{' '}
                        {item.nearby_landmark || item.display_address}
                      </Text>
                      <Text style={styles.spaciousFlatAllIn}>
                        Est. {formatINR(item.cost_summary.total_estimated_monthly_per_person)}/mo
                        all-in per person
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        )}

        {/* 3. Spacious Neighbourhoods Rail */}
        <View style={styles.sectionRow}>
          <View style={styles.sectionHeadCopy}>
            <Text style={styles.sectionRowTitle}>Explore Navi Mumbai neighbourhoods</Text>
          </View>
          <Pressable onPress={() => router.push('/flats')}>
            <Text style={styles.seeAllText}>All areas</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.spaciousRow}>
            {NEIGHBOURHOODS.map((loc) => (
              <Pressable
                key={loc.slug}
                style={styles.localityCard}
                onPress={() =>
                  router.push({ pathname: '/flats', params: { locality: loc.slug } })
                }
              >
                <Image source={loc.image} style={styles.localityImg} />
                <Text style={styles.localityName}>{loc.name}</Text>
                <Text style={styles.localityHint}>{loc.hint}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {/* 4. Deep Navy Bottom Value Banner */}
        <Pressable style={styles.bottomBanner} onPress={() => router.push('/flats')}>
          <Text style={styles.bottomBannerTitle}>
            Save a full month&apos;s brokerage, every time.
          </Text>
          <Text style={styles.bottomBannerSub}>
            Every findmeflats home splits rent, deposit, Wi-Fi, electricity, and maid share per person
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
  container: { padding: 18, paddingBottom: 40 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  logoImg: { width: 132, height: 25 },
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
    borderRadius: 20,
    backgroundColor: '#0F2442',
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 42,
    gap: 14,
  },
  heroCopy: {
    gap: 6,
  },
  heroFeaturePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 2,
  },
  heroFeatureDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: bhkColors.primary,
  },
  heroFeaturePillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  heroTitle: {
    minHeight: 64,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  heroSliderCard: {
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    paddingVertical: 14,
    gap: 12,
    overflow: 'hidden',
  },
  heroSlidePanel: {
    paddingHorizontal: 14,
    gap: 6,
  },
  heroSlideEyebrow: {
    color: '#FF9C73',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  heroSlideHeadline: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 22,
  },
  heroSub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255, 255, 255, 0.86)',
  },
  heroSlideTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  heroSlideTag: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  heroSlideTagText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '600',
  },
  heroSlideNav: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
  },
  heroSlidePill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  heroSlidePillActive: {
    backgroundColor: bhkColors.primary,
    borderColor: bhkColors.primary,
  },
  heroSlidePillText: {
    color: 'rgba(255, 255, 255, 0.86)',
    fontSize: 11,
    fontWeight: '600',
  },
  heroSlidePillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  searchCard: {
    marginTop: -26,
    marginHorizontal: 4,
    backgroundColor: bhkColors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: bhkColors.border,
    padding: 13,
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
  filterControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bhkSegment: {
    flex: 1,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: bhkColors.border,
    borderRadius: 6,
    backgroundColor: bhkColors.surfaceCard,
    overflow: 'hidden',
  },
  bhkSegBtn: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
  },
  bhkSegBtnActive: {
    backgroundColor: bhkColors.surface,
  },
  bhkSegText: { fontSize: 12, fontWeight: '500', color: bhkColors.textSecondary },
  bhkSegTextActive: { color: bhkColors.textPrimary, fontWeight: '700' },
  budgetBoxBtn: {
    borderWidth: 1,
    borderColor: bhkColors.border,
    backgroundColor: bhkColors.surface,
    borderRadius: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  budgetBoxBtnActive: {
    backgroundColor: bhkColors.primarySoft,
    borderColor: bhkColors.primary,
  },
  budgetBoxText: { fontSize: 12, fontWeight: '600', color: bhkColors.textSecondary },
  budgetBoxTextActive: { color: bhkColors.primary },
  browseAllInline: {
    alignSelf: 'flex-end',
    paddingTop: 2,
  },
  browseAllInlineText: {
    fontSize: 12,
    fontWeight: '700',
    color: bhkColors.primary,
  },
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
    marginTop: 28,
    marginBottom: 12,
  },
  sectionHeadCopy: { flex: 1, gap: 2 },
  sectionRowTitle: { fontSize: 17, fontWeight: '700', color: bhkColors.textPrimary },
  sectionRowSub: { fontSize: 12, color: bhkColors.textSecondary },
  seeAllText: { fontSize: 12, fontWeight: '700', color: bhkColors.primary },
  spaciousRow: { flexDirection: 'row', gap: 14 },
  spaciousFlatCard: {
    width: 256,
    gap: 9,
  },
  spaciousFlatImg: {
    width: '100%',
    height: 154,
    borderRadius: 14,
    backgroundColor: bhkColors.surfaceMuted,
  },
  spaciousFlatBody: { gap: 3, paddingHorizontal: 2 },
  spaciousFlatTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  spaciousFlatTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: bhkColors.textPrimary,
  },
  spaciousFlatPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: bhkColors.primary,
  },
  spaciousFlatSub: { fontSize: 12, color: bhkColors.textSecondary },
  spaciousFlatAllIn: { fontSize: 11, color: bhkColors.textSecondary },
  localityCard: {
    width: 168,
    gap: 6,
  },
  localityImg: {
    width: '100%',
    height: 104,
    borderRadius: 12,
    backgroundColor: bhkColors.surfaceMuted,
  },
  localityName: { fontSize: 14, fontWeight: '700', color: bhkColors.textPrimary },
  localityHint: { fontSize: 11, color: bhkColors.textSecondary },
  bottomBanner: {
    marginTop: 32,
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: '#E6DFD5',
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  bottomBannerTitle: { fontSize: 18, fontWeight: '700', color: bhkColors.textPrimary },
  bottomBannerSub: { fontSize: 12, lineHeight: 18, color: bhkColors.textSecondary },
  bottomBannerBtn: {
    marginTop: 6,
    alignSelf: 'flex-start',
    backgroundColor: bhkColors.primary,
    borderRadius: 9,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
});
