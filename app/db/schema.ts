import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  avatar: text('avatar'),
  authProvider: text('auth_provider').default('local'),
  vipStatus: text('vip_status').default('none'), // none, active, expired
  vipExpiryDate: integer('vip_expiry_date', { mode: 'timestamp' }),
  aiPlan: text('ai_plan').default('none'), // none, monthly, lifetime
  aiExpiryDate: integer('ai_expiry_date', { mode: 'timestamp' }),
  lastLoginAt: integer('last_login_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const pushTokens = sqliteTable('push_tokens', {
  id: text('id').primaryKey(), // We can use the token itself as ID, or a short ID
  userId: text('user_id'), // Optional, if logged in
  token: text('token').notNull(),
  platform: text('platform').default('web'),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const activeSessions = sqliteTable('active_sessions', {
  userId: text('user_id').primaryKey(),
  userName: text('user_name'),
  userAvatar: text('user_avatar'),
  platform: text('platform'),
  currentActivity: text('current_activity'),
  adsReward: integer('ads_reward').default(0),
  adsInterstitial: integer('ads_interstitial').default(0),
  adsBanner: integer('ads_banner').default(0),
  lastHeartbeatAt: integer('last_heartbeat_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const userActivityLogs = sqliteTable('user_activity_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: text('userId'),
  date: text('date'),
});

export const dramas = sqliteTable('dramas', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  genre: text('genre'),
  tag: text('tag'),
  cover: text('cover'),
  synopsis: text('synopsis'),
  rating: real('rating').default(0),
  releaseYear: integer('release_year'),
  totalEpisodes: integer('total_episodes').default(0),
  freeEpisodeCount: integer('free_episode_count').default(2),
  views: integer('views').default(0),
  watchSeconds: integer('watch_seconds').default(0),
  status: text('status').default('DRAFT'), // DRAFT, PUBLISHED
  localization: text('localization').default('SUB INDO'), // SUB INDO, DUB INDO
  region: text('region').default('BARAT'),
  type: text('type').default('MOVIE'),
  seriesStatus: text('series_status').default('ONGOING'), // ONGOING, COMPLETED
  partnerId: text('partner_id'),
});

export const creatorPartners = sqliteTable('creator_partners', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  channelName: text('channel_name'),
  channelUrl: text('channel_url'),
  contact: text('contact'),
  bankInfo: text('bank_info'),
  notes: text('notes'),
  accessToken: text('access_token'),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const dramaAdImpressions = sqliteTable('drama_ad_impressions', {
  id: text('id').primaryKey(),
  dramaId: text('drama_id').notNull(),
  episodeId: text('episode_id'),
  userId: text('user_id'),
  adType: text('ad_type').notNull(), // rewarded, interstitial, banner
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const partnerMonthlyRevenues = sqliteTable('partner_monthly_revenues', {
  month: text('month').primaryKey(), // YYYY-MM
  totalRevenueRp: integer('total_revenue_rp').default(0),
  creatorPoolPct: real('creator_pool_pct').default(30),
  basis: text('basis').default('views'), // views | ads
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const episodes = sqliteTable('episodes', {
  id: text('id').primaryKey(),
  dramaId: text('drama_id').notNull().references(() => dramas.id),
  epNumber: integer('ep_number').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  bunnyVideoId: text('bunny_video_id'),
  bunnyLibraryId: text('bunny_library_id'),
  playbackUrl: text('playback_url'),
  thumbnailUrl: text('thumbnail_url'),
  durationSec: integer('duration_sec'),
  views: integer('views').default(0),
  processingStatus: text('processing_status').default('processing'),
  isFreeDefault: integer('is_free_default', { mode: 'boolean' }).default(false),
  publishStatus: text('publish_status').default('DRAFT'),
  subtitles: text('subtitles'),
});

export const subscriptionPlans = sqliteTable('subscription_plans', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  durationDays: integer('duration_days').notNull(),
  price: integer('price').notNull(),
  promoLabel: text('promo_label'),
  isActive: integer('is_active', { mode: 'boolean' }).default(true),
});

export const paymentAccounts = sqliteTable('payment_accounts', {
  id: text('id').primaryKey(),
  channelType: text('channel_type').notNull(), // bank, e-wallet, qris
  bankOrProviderName: text('bank_or_provider_name').notNull(),
  accountNumber: text('account_number').notNull(),
  accountHolderName: text('account_holder_name').notNull(),
  qrImageUrl: text('qr_image_url'),
  isActive: integer('is_active', { mode: 'boolean' }).default(true),
});

export const adSettings = sqliteTable('ad_settings', {
  id: text('id').primaryKey(),
  adsEnabled: integer('ads_enabled', { mode: 'boolean' }).default(true),
  freeEpisodeCount: integer('free_episode_count').default(2),
  episodesUnlockedPerAd: integer('episodes_unlocked_per_ad').default(2),
  dailyAdUnlockLimit: integer('daily_ad_unlock_limit').default(10),

  // --- 2 KOLOM BARU UNTUK BANNER ADMOB (300x50) ---
  admobBannerId: text('admob_banner_id').default(''),
  admobEnabled: integer('admob_enabled', { mode: 'boolean' }).default(true),
  // ------------------------------------------------

  androidUnitId: text('android_unit_id'),
  iosUnitId: text('ios_unit_id'),
  androidInterstitialUnitId: text('android_interstitial_unit_id'),
  iosInterstitialUnitId: text('ios_interstitial_unit_id'),
  webVastUrl: text('web_vast_url'),
  webVastUrl2: text('web_vast_url2'),
  webVastUrl3: text('web_vast_url3'),
  nativeGridAdHtml: text('native_grid_ad_html'),
  carouselBannerAdHtml: text('carousel_banner_ad_html'),
  detailBannerAd1: text('detail_banner_ad1'),
  detailBannerAd2: text('detail_banner_ad2'),
  vastTopLeftVideo: text('vast_top_left_video'),
  vastTopRightVideo: text('vast_top_right_video'),
  vastBottomLeftVideo: text('vast_bottom_left_video'),
  vastBottomRightVideo: text('vast_bottom_right_video'),
  vastTopCenterBanner: text('vast_top_center_banner'),
  vastBottomCenterBanner: text('vast_bottom_center_banner'),
  movieVastUrl: text('movie_vast_url'),
  movieVastUrl2: text('movie_vast_url2'),
  movieVastUrl3: text('movie_vast_url3'),
  movieVastIntervalMin: integer('movie_vast_interval_min').default(3),
  movieNativeAdHtml: text('movie_native_ad_html'),
  movieBanner1: text('movie_banner_1'),
  movieBanner2: text('movie_banner_2'),
  movieBanner3: text('movie_banner_3'),
  movieBanner4: text('movie_banner_4'),
  movieBanner5: text('movie_banner_5'),
  movieBanner6: text('movie_banner_6'),
  r2AccessKey: text('r2_access_key'),
  r2SecretKey: text('r2_secret_key'),
  r2Endpoint: text('r2_endpoint'),
  r2BucketName: text('r2_bucket_name'),
  r2PublicDomain: text('r2_public_domain'),
});

export const transactions = sqliteTable('transactions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  packageId: text('package_id').notNull().references(() => subscriptionPlans.id),
  amount: integer('amount').notNull(),
  paymentMethod: text('payment_method'), // manual_transfer, gateway
  status: text('status').default('pending'), // pending, success, rejected
  proofOfPaymentUrl: text('proof_of_payment_url'),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const dramaLikes = sqliteTable('drama_likes', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  dramaId: text('drama_id').notNull().references(() => dramas.id),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const dramaComments = sqliteTable('drama_comments', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  dramaId: text('drama_id').notNull().references(() => dramas.id),
  content: text('content').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const adViews = sqliteTable('ad_views', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  episodeId: text('episode_id').notNull().references(() => episodes.id),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const analyticsEvents = sqliteTable('analytics_events', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => users.id),
  eventType: text('event_type').notNull(), // paywall_view, checkout_start, payment_success
  metadata: text('metadata'), // JSON string for additional data
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const userInteractions = sqliteTable('user_interactions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(), // Can be Guest ID or User ID
  dramaId: text('drama_id').notNull(),
  episodeId: text('episode_id'),
  interactionType: text('interaction_type').notNull(), // 'VIEW_EPISODE', 'SKIP_VIDEO', 'LIKE_DRAMA', 'ADD_FAVORITE'
  weight: real('weight').default(1.0),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const appSettings = sqliteTable('app_settings', {
  id: text('id').primaryKey(),
  privacyPolicy: text('privacy_policy'),
  termsConditions: text('terms_conditions'),
  supportContact: text('support_contact'),
  genres: text('genres'),
  years: text('years'),
});

export const weeklyWatchStats = sqliteTable('weekly_watch_stats', {
  id: text('id').primaryKey(), // e.g. "2026-W31_userId"
  weekId: text('week_id').notNull(), // e.g. "2026-W31"
  userId: text('user_id').notNull().references(() => users.id),
  totalWatchSeconds: integer('total_watch_seconds').default(0),
  checkinDaysCount: integer('checkin_days_count').default(0),
  lastCheckinDate: text('last_checkin_date'), // YYYY-MM-DD
  isDisqualified: integer('is_disqualified', { mode: 'boolean' }).default(false),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const rewardClaims = sqliteTable('reward_claims', {
  id: text('id').primaryKey(),
  weekId: text('week_id').notNull(),
  userId: text('user_id').notNull().references(() => users.id),
  userName: text('user_name'),
  userEmail: text('user_email'),
  totalWatchSeconds: integer('total_watch_seconds').default(0),
  bankName: text('bank_name').notNull(), // DANA, BCA, GoPay, etc.
  accountNumber: text('account_number').notNull(),
  accountHolderName: text('account_holder_name').notNull(),
  amount: integer('amount').default(15000),
  status: text('status').default('PENDING'), // PENDING, APPROVED
  proofUrl: text('proof_url'), // Link/URL bukti transfer oleh Admin
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});



export const movies = sqliteTable('movies', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  genre: text('genre'),
  type: text('type').default('MOVIE'), // MOVIE, SERIES
  region: text('region').default('BARAT'), // BARAT, INDONESIA, ASIA, dll
  cover: text('cover'),
  synopsis: text('synopsis'),
  rating: real('rating').default(0),
  quality: text('quality').default('HD'),
  durationStr: text('duration_str'),
  releaseYear: integer('release_year'),
  totalEpisodes: integer('total_episodes').default(0),
  views: integer('views').default(0),
  watchSeconds: integer('watch_seconds').default(0),
  status: text('status').default('DRAFT'), // DRAFT, PUBLISHED
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const movieEpisodes = sqliteTable('movie_episodes', {
  id: text('id').primaryKey(),
  movieId: text('movie_id').notNull().references(() => movies.id),
  epNumber: integer('ep_number').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  videoUrl: text('video_url'), // Cloudflare R2 / GDrive URL
  durationSec: integer('duration_sec'),
  views: integer('views').default(0),
  subtitles: text('subtitles'), // JSON string representing array of subtitles
  status: text('status').default('ready'),
});

export const referrals = sqliteTable('referrals', {
  id: text('id').primaryKey(),
  inviterId: text('inviter_id').notNull().references(() => users.id),
  inviteeId: text('invitee_id').notNull().references(() => users.id),
  status: text('status').default('PENDING'), // PENDING, ACTIVE, COMPLETED
  
  // Tracking milestone claims
  claimedDay1: integer('claimed_day_1', { mode: 'boolean' }).default(false),
  claimedDay2: integer('claimed_day_2', { mode: 'boolean' }).default(false),
  claimedDay3: integer('claimed_day_3', { mode: 'boolean' }).default(false),
  claimedDay7: integer('claimed_day_7', { mode: 'boolean' }).default(false),
  claimedDay14: integer('claimed_day_14', { mode: 'boolean' }).default(false),
  claimedDay30: integer('claimed_day_30', { mode: 'boolean' }).default(false),
  
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const referralBalances = sqliteTable('referral_balances', {
  userId: text('user_id').primaryKey().references(() => users.id),
  balance: integer('balance').default(0),
  totalEarned: integer('total_earned').default(0),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const referralClaims = sqliteTable('referral_claims', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id),
  amount: integer('amount').notNull(),
  bankName: text('bank_name').notNull(),
  accountNumber: text('account_number').notNull(),
  accountHolderName: text('account_holder_name').notNull(),
  status: text('status').default('PENDING'), // PENDING, APPROVED, REJECTED
  proofUrl: text('proof_url'),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

export const dailyWatchStats = sqliteTable('daily_watch_stats', {
  id: text('id').primaryKey(), // Usually "userId_YYYY-MM-DD"
  userId: text('user_id').notNull().references(() => users.id),
  dateStr: text('date_str').notNull(), // YYYY-MM-DD
  totalWatchSeconds: integer('total_watch_seconds').default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});
