-- Usa IF NOT EXISTS para adotar bancos criados antes do Drizzle. Veja server/database.ts.
CREATE TABLE IF NOT EXISTS `admin_credentials` (
	`id` integer PRIMARY KEY NOT NULL,
	`salt` text NOT NULL,
	`verifier` text NOT NULL,
	`sealed` text,
	`expires` integer,
	CONSTRAINT "admin_credentials_single" CHECK("admin_credentials"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `administration` (
	`id` integer PRIMARY KEY NOT NULL,
	`otp` text,
	`expires` integer,
	`attempts` integer,
	`session` text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `blocks` (
	`owner` integer NOT NULL,
	`target` integer NOT NULL,
	PRIMARY KEY(`owner`, `target`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sender` integer NOT NULL,
	`recipient` integer NOT NULL,
	`kind` text NOT NULL,
	`body` text NOT NULL,
	`time` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `message_recipient` ON `events` (`recipient`,`sender`,`id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `message_reads` (
	`owner` integer NOT NULL,
	`peer` integer NOT NULL,
	`through_id` integer NOT NULL,
	PRIMARY KEY(`owner`, `peer`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `people` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`invite` text,
	`expires` integer,
	`session` text,
	`seen` integer DEFAULT 0,
	`family` text DEFAULT 'Principal' NOT NULL,
	`avatar` text,
	`photoVersion` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `push_config` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_key` text NOT NULL,
	`private_key` text NOT NULL,
	CONSTRAINT "push_config_single" CHECK("push_config"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `push_subscriptions` (
	`endpoint` text PRIMARY KEY NOT NULL,
	`owner` integer NOT NULL,
	`session` text NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `push_owner` ON `push_subscriptions` (`owner`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `removals` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner` integer NOT NULL,
	`message` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `removals_owner_message` ON `removals` (`owner`,`message`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `reviews` (
	`person` integer PRIMARY KEY NOT NULL,
	`credential` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `reviews_credential_unique` ON `reviews` (`credential`);