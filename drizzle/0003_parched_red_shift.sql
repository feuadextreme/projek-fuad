CREATE TABLE `active_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`app_type` text DEFAULT 'drama',
	`last_seen_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ad_views` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`episode_id` text NOT NULL,
	`created_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `analytics_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`event_type` text NOT NULL,
	`metadata` text,
	`created_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `app_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`privacy_policy` text,
	`terms_conditions` text,
	`support_contact` text,
	`genres` text,
	`years` text
);
--> statement-breakpoint
CREATE TABLE `daily_watch_stats` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`date_str` text NOT NULL,
	`total_watch_seconds` integer DEFAULT 0,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `movie_episodes` (
	`id` text PRIMARY KEY NOT NULL,
	`movie_id` text NOT NULL,
	`ep_number` integer NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`video_url` text,
	`duration_sec` integer,
	`views` integer DEFAULT 0,
	`subtitles` text,
	`status` text DEFAULT 'ready',
	FOREIGN KEY (`movie_id`) REFERENCES `movies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `movies` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`genre` text,
	`type` text DEFAULT 'MOVIE',
	`region` text DEFAULT 'BARAT',
	`cover` text,
	`synopsis` text,
	`rating` real DEFAULT 0,
	`quality` text DEFAULT 'HD',
	`duration_str` text,
	`release_year` integer,
	`total_episodes` integer DEFAULT 0,
	`views` integer DEFAULT 0,
	`status` text DEFAULT 'DRAFT',
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `push_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`token` text NOT NULL,
	`platform` text DEFAULT 'web',
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `referral_balances` (
	`user_id` text PRIMARY KEY NOT NULL,
	`balance` integer DEFAULT 0,
	`total_earned` integer DEFAULT 0,
	`updated_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `referral_claims` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`amount` integer NOT NULL,
	`bank_name` text NOT NULL,
	`account_number` text NOT NULL,
	`account_holder_name` text NOT NULL,
	`status` text DEFAULT 'PENDING',
	`proof_url` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `referrals` (
	`id` text PRIMARY KEY NOT NULL,
	`inviter_id` text NOT NULL,
	`invitee_id` text NOT NULL,
	`status` text DEFAULT 'PENDING',
	`claimed_day_1` integer DEFAULT false,
	`claimed_day_2` integer DEFAULT false,
	`claimed_day_3` integer DEFAULT false,
	`claimed_day_7` integer DEFAULT false,
	`claimed_day_14` integer DEFAULT false,
	`claimed_day_30` integer DEFAULT false,
	`created_at` integer,
	FOREIGN KEY (`inviter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`invitee_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `reward_claims` (
	`id` text PRIMARY KEY NOT NULL,
	`week_id` text NOT NULL,
	`user_id` text NOT NULL,
	`user_name` text,
	`user_email` text,
	`total_watch_seconds` integer DEFAULT 0,
	`bank_name` text NOT NULL,
	`account_number` text NOT NULL,
	`account_holder_name` text NOT NULL,
	`amount` integer DEFAULT 50000,
	`status` text DEFAULT 'PENDING',
	`proof_url` text,
	`created_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `user_interactions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`drama_id` text NOT NULL,
	`episode_id` text,
	`interaction_type` text NOT NULL,
	`weight` real DEFAULT 1,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `weekly_watch_stats` (
	`id` text PRIMARY KEY NOT NULL,
	`week_id` text NOT NULL,
	`user_id` text NOT NULL,
	`total_watch_seconds` integer DEFAULT 0,
	`checkin_days_count` integer DEFAULT 0,
	`last_checkin_date` text,
	`is_disqualified` integer DEFAULT false,
	`updated_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `admob_banner_id` text DEFAULT '';--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `admob_enabled` integer DEFAULT true;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `android_interstitial_unit_id` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `ios_interstitial_unit_id` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `web_vast_url` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `web_vast_url2` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `web_vast_url3` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `native_grid_ad_html` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `carousel_banner_ad_html` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `detail_banner_ad1` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `detail_banner_ad2` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `vast_top_left_video` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `vast_top_right_video` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `vast_bottom_left_video` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `vast_bottom_right_video` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `vast_top_center_banner` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `vast_bottom_center_banner` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_vast_url` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_vast_url2` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_vast_url3` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_vast_interval_min` integer DEFAULT 3;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_native_ad_html` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_banner_1` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_banner_2` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_banner_3` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_banner_4` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_banner_5` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `movie_banner_6` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `r2_access_key` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `r2_secret_key` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `r2_endpoint` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `r2_bucket_name` text;--> statement-breakpoint
ALTER TABLE `ad_settings` ADD `r2_public_domain` text;--> statement-breakpoint
ALTER TABLE `dramas` ADD `release_year` integer;--> statement-breakpoint
ALTER TABLE `dramas` ADD `views` integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE `episodes` ADD `views` integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE `episodes` ADD `subtitles` text;--> statement-breakpoint
ALTER TABLE `users` ADD `avatar` text;--> statement-breakpoint
ALTER TABLE `users` ADD `last_login_at` integer;