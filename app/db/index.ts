import { drizzle } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import * as schema from './schema';
import fs from 'fs';
import path from 'path';

export function getDbPath(): string {
  // 1. Determine target database path
  const targetDbPath =
    process.env.DATABASE_URL ||
    (fs.existsSync('/app/data') ? '/app/data/sqlite.db' : path.join(process.cwd(), 'sqlite.db'));
  const localSeedPath = path.join(process.cwd(), 'sqlite.db');

  // 2. If targetDbPath is different from our local seed database (e.g. /app/data/sqlite.db in volume),
  // ensure the directory exists and copy the initial seed db if target is missing or 0 bytes!
  if (targetDbPath !== localSeedPath) {
    let needsCopy = false;
    if (!fs.existsSync(targetDbPath)) {
      needsCopy = true;
    } else {
      try {
        const stats = fs.statSync(targetDbPath);
        if (stats.size === 0) {
          needsCopy = true;
        }
      } catch (err) {
        needsCopy = true;
      }
    }

    try {
      const parentDir = path.dirname(targetDbPath);
      if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
      }
    } catch (e) {
      // ignore
    }

    if (needsCopy && fs.existsSync(localSeedPath)) {
      try {
        fs.copyFileSync(localSeedPath, targetDbPath);
        console.log(`✅ Successfully initialized seed sqlite.db to ${targetDbPath}`);
      } catch (err) {
        console.error(`❌ Failed to copy seed database to ${targetDbPath}:`, err);
      }
    }
  }

  return targetDbPath;
}

const dbPath = getDbPath();
export const sqlite = new Database(dbPath);
export const db = drizzle(sqlite, { schema });

// Ensure all core tables exist on fresh deployments (e.g. Coolify persistent volume)
try {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      name TEXT NOT NULL,
      avatar TEXT,
      auth_provider TEXT DEFAULT 'local',
      vip_status TEXT DEFAULT 'none',
      vip_expiry_date INTEGER,
      ai_plan TEXT DEFAULT 'none',
      ai_expiry_date INTEGER,
      last_login_at INTEGER,
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS dramas (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      genre TEXT,
      tag TEXT,
      cover TEXT,
      synopsis TEXT,
      rating REAL DEFAULT 0,
      release_year INTEGER,
      total_episodes INTEGER DEFAULT 0,
      free_episode_count INTEGER DEFAULT 2,
      views INTEGER DEFAULT 0,
      status TEXT DEFAULT 'DRAFT',
      localization TEXT DEFAULT 'SUB INDO',
      region TEXT DEFAULT 'BARAT',
      type TEXT DEFAULT 'MOVIE',
      series_status TEXT DEFAULT 'ONGOING'
    );
    CREATE TABLE IF NOT EXISTS episodes (
      id TEXT PRIMARY KEY,
      drama_id TEXT NOT NULL REFERENCES dramas(id),
      ep_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      bunny_video_id TEXT,
      bunny_library_id TEXT,
      playback_url TEXT,
      thumbnail_url TEXT,
      duration_sec INTEGER,
      views INTEGER DEFAULT 0,
      processing_status TEXT DEFAULT 'processing',
      is_free_default INTEGER DEFAULT 0,
      publish_status TEXT DEFAULT 'DRAFT',
      subtitles TEXT
    );
    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      price INTEGER NOT NULL,
      promo_label TEXT,
      is_active INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS payment_accounts (
      id TEXT PRIMARY KEY,
      channel_type TEXT NOT NULL,
      bank_or_provider_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_holder_name TEXT NOT NULL,
      qr_image_url TEXT,
      is_active INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS ad_settings (
      id TEXT PRIMARY KEY,
      ads_enabled INTEGER DEFAULT 1,
      free_episode_count INTEGER DEFAULT 2,
      episodes_unlocked_per_ad INTEGER DEFAULT 2,
      daily_ad_unlock_limit INTEGER DEFAULT 10,
      admob_banner_id TEXT DEFAULT '',
      admob_enabled INTEGER DEFAULT 1,
      android_unit_id TEXT,
      ios_unit_id TEXT,
      android_interstitial_unit_id TEXT,
      ios_interstitial_unit_id TEXT,
      web_vast_url TEXT,
      web_vast_url2 TEXT,
      web_vast_url3 TEXT,
      native_grid_ad_html TEXT,
      carousel_banner_ad_html TEXT,
      detail_banner_ad1 TEXT,
      detail_banner_ad2 TEXT,
      vast_top_left_video TEXT,
      vast_top_right_video TEXT,
      vast_bottom_left_video TEXT,
      vast_bottom_right_video TEXT,
      vast_top_center_banner TEXT,
      vast_bottom_center_banner TEXT,
      movie_vast_url TEXT,
      movie_vast_url2 TEXT,
      movie_vast_url3 TEXT,
      movie_vast_interval_min INTEGER DEFAULT 3,
      movie_native_ad_html TEXT,
      movie_banner_1 TEXT,
      movie_banner_2 TEXT,
      movie_banner_3 TEXT,
      movie_banner_4 TEXT,
      movie_banner_5 TEXT,
      movie_banner_6 TEXT,
      r2_access_key TEXT,
      r2_secret_key TEXT,
      r2_endpoint TEXT,
      r2_bucket_name TEXT,
      r2_public_domain TEXT
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      package_id TEXT NOT NULL REFERENCES subscription_plans(id),
      amount INTEGER NOT NULL,
      payment_method TEXT,
      status TEXT DEFAULT 'pending',
      proof_of_payment_url TEXT,
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS drama_likes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      drama_id TEXT NOT NULL REFERENCES dramas(id),
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS drama_comments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      drama_id TEXT NOT NULL REFERENCES dramas(id),
      content TEXT NOT NULL,
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS ad_views (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      episode_id TEXT NOT NULL REFERENCES episodes(id),
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS analytics_events (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id),
      event_type TEXT NOT NULL,
      metadata TEXT,
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS user_interactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      drama_id TEXT NOT NULL,
      episode_id TEXT,
      interaction_type TEXT NOT NULL,
      weight REAL DEFAULT 1.0,
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS app_settings (
      id TEXT PRIMARY KEY,
      privacy_policy TEXT,
      terms_conditions TEXT,
      support_contact TEXT,
      genres TEXT,
      years TEXT
    );
    CREATE TABLE IF NOT EXISTS referrals (
      id TEXT PRIMARY KEY,
      inviter_id TEXT NOT NULL REFERENCES users(id),
      invitee_id TEXT NOT NULL REFERENCES users(id),
      status TEXT DEFAULT 'PENDING',
      claimed_day_1 INTEGER DEFAULT 0,
      claimed_day_2 INTEGER DEFAULT 0,
      claimed_day_3 INTEGER DEFAULT 0,
      claimed_day_7 INTEGER DEFAULT 0,
      claimed_day_14 INTEGER DEFAULT 0,
      claimed_day_30 INTEGER DEFAULT 0,
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS referral_balances (
      user_id TEXT PRIMARY KEY REFERENCES users(id),
      balance INTEGER DEFAULT 0,
      total_earned INTEGER DEFAULT 0,
      updated_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS referral_claims (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      bank_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_holder_name TEXT NOT NULL,
      status TEXT DEFAULT 'PENDING',
      proof_url TEXT,
      created_at INTEGER,
      updated_at INTEGER
    );
  `);
} catch (e) {
  console.error("Failed to create core tables:", e);
}

try {
  sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN web_vast_url TEXT;`);
} catch (e) {
  // column already exists, ignore
}

try {
  sqlite.exec(`ALTER TABLE episodes ADD COLUMN subtitles TEXT;`);
} catch (e) {
  // column already exists, ignore
}

try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN carousel_banner_ad_html TEXT;`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN android_interstitial_unit_id TEXT;`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN ios_interstitial_unit_id TEXT;`); } catch(e) {}

// New migrations for year filter
try { sqlite.exec(`ALTER TABLE dramas ADD COLUMN release_year INTEGER;`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE dramas ADD COLUMN localization TEXT DEFAULT 'SUB INDO';`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE dramas ADD COLUMN region TEXT DEFAULT 'BARAT';`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE dramas ADD COLUMN type TEXT DEFAULT 'MOVIE';`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE app_settings ADD COLUMN years TEXT;`); } catch(e) {}

// Movie Ad Fields auto-migration
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN r2_access_key TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN r2_secret_key TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN r2_endpoint TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN r2_bucket_name TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN r2_public_domain TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN web_vast_url2 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN detail_banner_ad1 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN detail_banner_ad2 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN web_vast_url3 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN native_grid_ad_html TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN vast_top_left_video TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN vast_top_right_video TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN vast_bottom_left_video TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN vast_bottom_right_video TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN vast_top_center_banner TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN vast_bottom_center_banner TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_vast_url TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_vast_url2 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_vast_url3 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_vast_interval_min INTEGER DEFAULT 3`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_native_ad_html TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_banner_1 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_banner_2 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_banner_3 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_banner_4 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_banner_5 TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE ad_settings ADD COLUMN movie_banner_6 TEXT`); } catch(e) {}


try {
  sqlite.exec(`
    ALTER TABLE movies ADD COLUMN quality TEXT DEFAULT 'HD';
  `);
} catch (e) {}
try {
  sqlite.exec(`
    ALTER TABLE movies ADD COLUMN duration_str TEXT;
  `);
} catch (e) {}
try {
  sqlite.exec(`
    ALTER TABLE movies ADD COLUMN release_year INTEGER;
  `);
} catch (e) {}

// Auto-migrate tables that were added later (like push_tokens)
try {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS push_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      token TEXT NOT NULL,
      platform TEXT DEFAULT 'web',
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS weekly_watch_stats (
      id TEXT PRIMARY KEY,
      week_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      total_watch_seconds INTEGER DEFAULT 0,
      checkin_days_count INTEGER DEFAULT 0,
      last_checkin_date TEXT,
      is_disqualified INTEGER DEFAULT 0,
      updated_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS reward_claims (
      id TEXT PRIMARY KEY,
      week_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT,
      user_email TEXT,
      total_watch_seconds INTEGER DEFAULT 0,
      bank_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_holder_name TEXT NOT NULL,
      amount INTEGER DEFAULT 15000,
      status TEXT DEFAULT 'PENDING',
      proof_url TEXT,
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS movies (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      genre TEXT,
      type TEXT DEFAULT 'MOVIE',
      region TEXT DEFAULT 'BARAT',
      cover TEXT,
      synopsis TEXT,
      rating REAL DEFAULT 0,
      quality TEXT DEFAULT 'HD',
      duration_str TEXT,
      release_year INTEGER,
      total_episodes INTEGER DEFAULT 0,
      views INTEGER DEFAULT 0,
      status TEXT DEFAULT 'DRAFT',
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS movie_episodes (
      id TEXT PRIMARY KEY,
      movie_id TEXT NOT NULL REFERENCES movies(id),
      ep_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      video_url TEXT,
      duration_sec INTEGER,
      views INTEGER DEFAULT 0,
      subtitles TEXT,
      status TEXT DEFAULT 'ready'
    );
    CREATE TABLE IF NOT EXISTS daily_watch_stats (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      date_str TEXT NOT NULL,
      total_watch_seconds INTEGER DEFAULT 0,
      created_at INTEGER,
      updated_at INTEGER
    );
  `);
} catch (e) {
  console.error("Failed to auto-migrate tables:", e);
}

// Auto-migrate new referral columns
try { sqlite.exec(`ALTER TABLE referrals ADD COLUMN claimed_day_1 INTEGER DEFAULT 0`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE referrals ADD COLUMN claimed_day_2 INTEGER DEFAULT 0`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE referrals ADD COLUMN claimed_day_3 INTEGER DEFAULT 0`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE referrals ADD COLUMN claimed_day_7 INTEGER DEFAULT 0`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE referrals ADD COLUMN claimed_day_14 INTEGER DEFAULT 0`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE referrals ADD COLUMN claimed_day_30 INTEGER DEFAULT 0`); } catch(e) {}

// Auto-migrate AI Studio subscription columns for users
try { sqlite.exec(`ALTER TABLE users ADD COLUMN ai_plan TEXT DEFAULT 'none'`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE users ADD COLUMN ai_expiry_date INTEGER`); } catch(e) {}

// Auto-migrate Creator Partners & Drama Ad Impressions
try { sqlite.exec(`ALTER TABLE dramas ADD COLUMN partner_id TEXT`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE dramas ADD COLUMN watch_seconds INTEGER DEFAULT 0`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE movies ADD COLUMN watch_seconds INTEGER DEFAULT 0`); } catch(e) {}
try { sqlite.exec(`ALTER TABLE creator_partners ADD COLUMN access_token TEXT`); } catch(e) {}
try {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS creator_partners (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      channel_name TEXT,
      channel_url TEXT,
      contact TEXT,
      bank_info TEXT,
      notes TEXT,
      access_token TEXT,
      created_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS drama_ad_impressions (
      id TEXT PRIMARY KEY,
      drama_id TEXT NOT NULL,
      episode_id TEXT,
      user_id TEXT,
      ad_type TEXT NOT NULL,
      created_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_drama_ad_impressions_drama_time ON drama_ad_impressions(drama_id, created_at);
    CREATE TABLE IF NOT EXISTS partner_monthly_revenues (
      month TEXT PRIMARY KEY,
      total_revenue_rp INTEGER DEFAULT 0,
      creator_pool_pct REAL DEFAULT 30,
      basis TEXT DEFAULT 'views',
      updated_at INTEGER
    );
  `);
} catch (e) {
  console.error("Failed to create creator_partners / drama_ad_impressions tables:", e);
}

// Auto-migrate active_sessions new schema and user_activity_logs
try {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS user_activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId TEXT,
      date TEXT,
      UNIQUE(userId, date)
    );
  `);
} catch (e) {
  console.error("Failed to create user_activity_logs:", e);
}

try {
  // We recreate the active_sessions table because it's transient and the previous schema might have wrong primary keys.
  sqlite.exec(`DROP TABLE IF EXISTS active_sessions`);
  sqlite.exec(`
    CREATE TABLE active_sessions (
      user_id TEXT PRIMARY KEY,
      user_name TEXT,
      user_avatar TEXT,
      platform TEXT,
      current_activity TEXT,
      ads_reward INTEGER DEFAULT 0,
      ads_interstitial INTEGER DEFAULT 0,
      ads_banner INTEGER DEFAULT 0,
      last_heartbeat_at INTEGER
    );
  `);
} catch(e) {
  console.error("Failed to recreate active_sessions:", e);
}
