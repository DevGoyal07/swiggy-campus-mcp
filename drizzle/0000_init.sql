CREATE TABLE `campus_context` (
	`id` text PRIMARY KEY NOT NULL,
	`campus_name` text NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`active_day` text NOT NULL,
	`mess_menu_json` text NOT NULL,
	`active_calendar_event` text,
	`active_scenario` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `chat_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`role` text NOT NULL,
	`content_json` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `chat_student_created_idx` ON `chat_messages` (`student_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `ledger_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`pool_id` text NOT NULL,
	`student_id` text NOT NULL,
	`entry_type` text NOT NULL,
	`amount_paise` integer NOT NULL,
	`reason` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`pool_id`) REFERENCES `wing_pools`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ledger_amount_is_paise" CHECK(typeof("ledger_entries"."amount_paise") = 'integer' AND "ledger_entries"."amount_paise" >= 0)
);
--> statement-breakpoint
CREATE INDEX `ledger_pool_student_idx` ON `ledger_entries` (`pool_id`,`student_id`);--> statement-breakpoint
CREATE TABLE `mcp_oauth_clients` (
	`server` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`authorization_endpoint` text NOT NULL,
	`token_endpoint` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `mcp_sessions` (
	`server` text PRIMARY KEY NOT NULL,
	`access_token_enc` text NOT NULL,
	`refresh_token_enc` text,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `mcp_telemetry_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`timestamp` text NOT NULL,
	`server` text NOT NULL,
	`tool_name` text NOT NULL,
	`args_redacted_json` text,
	`response_redacted_json` text,
	`latency_ms` integer NOT NULL,
	`status` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `telemetry_timestamp_idx` ON `mcp_telemetry_logs` (`timestamp`);--> statement-breakpoint
CREATE TABLE `mcp_tool_catalog` (
	`id` text PRIMARY KEY NOT NULL,
	`server` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`input_schema_json` text NOT NULL,
	`is_llm_allowed` integer DEFAULT false NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `oauth_states` (
	`state` text PRIMARY KEY NOT NULL,
	`server` text NOT NULL,
	`code_verifier` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `order_mates_graph` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`mate_id` text NOT NULL,
	`shared_orders_count` integer NOT NULL,
	`last_ordered_together` text NOT NULL,
	`usual_craving_tag` text NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`mate_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `pool_members` (
	`id` text PRIMARY KEY NOT NULL,
	`pool_id` text NOT NULL,
	`student_id` text NOT NULL,
	`items_json` text NOT NULL,
	`items_subtotal_paise` integer NOT NULL,
	`payment_status` text DEFAULT 'UNPAID' NOT NULL,
	`joined_at` text NOT NULL,
	FOREIGN KEY (`pool_id`) REFERENCES `wing_pools`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pool_members_pool_student_idx` ON `pool_members` (`pool_id`,`student_id`);--> statement-breakpoint
CREATE TABLE `students` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`hostel_id` text NOT NULL,
	`floor` integer NOT NULL,
	`budget_default_paise` integer DEFAULT 12000 NOT NULL,
	`dietary_pref` text NOT NULL,
	`equipment` text DEFAULT 'NONE' NOT NULL,
	`schedule_json` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `wing_pools` (
	`id` text PRIMARY KEY NOT NULL,
	`vertical` text NOT NULL,
	`hostel_id` text NOT NULL,
	`floor` integer NOT NULL,
	`drop_point_id` text NOT NULL,
	`merchant_id` text NOT NULL,
	`merchant_name` text NOT NULL,
	`window_label` text NOT NULL,
	`cutoff_at` text NOT NULL,
	`min_members` integer DEFAULT 2 NOT NULL,
	`max_members` integer DEFAULT 8 NOT NULL,
	`max_basket_paise` integer DEFAULT 100000 NOT NULL,
	`status` text DEFAULT 'OPEN' NOT NULL,
	`idempotency_key` text NOT NULL,
	`swiggy_order_id` text,
	`live_swiggy_fee_paise` integer,
	`locker_pin` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wing_pools_idempotency_key_unique` ON `wing_pools` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `wing_pools_hostel_status_idx` ON `wing_pools` (`hostel_id`,`status`);