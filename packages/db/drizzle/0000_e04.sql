CREATE TABLE "customer_link_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by_user_id" uuid,
	CONSTRAINT "customer_link_requests_status_ck" CHECK ("customer_link_requests"."status" in ('PENDING', 'APPROVED', 'REJECTED'))
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"kind" text DEFAULT 'PERSON' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"search_text" text NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_tenant_phone_uq" UNIQUE("tenant_id","phone"),
	CONSTRAINT "customers_kind_ck" CHECK ("customers"."kind" in ('PERSON', 'BUSINESS'))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "tenant_settings" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"timezone" text DEFAULT 'Europe/Prague' NOT NULL,
	"open_weekdays" integer[] DEFAULT '{1,2,3,4,5,6}' NOT NULL,
	"opening_minute" integer DEFAULT 420 NOT NULL,
	"closing_minute" integer DEFAULT 900 NOT NULL,
	"plan_cutoff_minute" integer DEFAULT 960 NOT NULL,
	"order_reminder_minute" integer DEFAULT 1020 NOT NULL,
	"order_deadline_minute" integer DEFAULT 1080 NOT NULL,
	"prep_window_start_minute" integer DEFAULT 750 NOT NULL,
	"prep_window_end_minute" integer DEFAULT 900 NOT NULL,
	"same_day_lead_minutes" integer DEFAULT 60 NOT NULL,
	"no_show_grace_minutes" integer DEFAULT 30 NOT NULL,
	"no_show_block_threshold" integer DEFAULT 3 NOT NULL,
	"no_show_window_days" integer DEFAULT 90 NOT NULL,
	"horizon_days" integer DEFAULT 14 NOT NULL,
	"seasonal_horizon_days" integer DEFAULT 30 NOT NULL,
	"online_max_line_qty" integer DEFAULT 30 NOT NULL,
	"online_max_total_qty" integer DEFAULT 60 NOT NULL,
	"walkin_safety_permille" integer DEFAULT 50 NOT NULL,
	"labor_efficiency_permille" integer DEFAULT 850 NOT NULL,
	"target_margin_permille" integer DEFAULT 200 NOT NULL,
	"supplier_name" text DEFAULT '' NOT NULL,
	"supplier_email" text DEFAULT '' NOT NULL,
	"contact_phone" text DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenants_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text NOT NULL,
	"display_name" text NOT NULL,
	"customer_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_tenant_email_uq" UNIQUE("tenant_id","email"),
	CONSTRAINT "users_role_ck" CHECK ("users"."role" in ('OWNER', 'STAFF', 'BAKER', 'CUSTOMER'))
);
--> statement-breakpoint
CREATE TABLE "bake_programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"cycle_minutes" integer NOT NULL,
	"sort_order" integer NOT NULL,
	CONSTRAINT "bake_programs_tenant_code_uq" UNIQUE("tenant_id","code")
);
--> statement-breakpoint
CREATE TABLE "calendar_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"date" date NOT NULL,
	"is_open" boolean NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	CONSTRAINT "calendar_exceptions_tenant_date_uq" UNIQUE("tenant_id","date")
);
--> statement-breakpoint
CREATE TABLE "pickup_slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"capacity_units" integer DEFAULT 0 NOT NULL,
	"cycle_minutes" integer DEFAULT 0 NOT NULL,
	"efficiency_permille" integer DEFAULT 700 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"sort_order" integer NOT NULL,
	CONSTRAINT "resources_tenant_code_uq" UNIQUE("tenant_id","code"),
	CONSTRAINT "resources_kind_ck" CHECK ("resources"."kind" in ('MIXER', 'OVEN', 'FRYER', 'LABOR', 'OTHER'))
);
--> statement-breakpoint
CREATE TABLE "shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"weekday" integer NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"bakers" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "waves" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"start_minute" integer NOT NULL,
	"oven_start_minute" integer NOT NULL,
	"ready_minute" integer NOT NULL,
	"sort_order" integer NOT NULL,
	CONSTRAINT "waves_tenant_code_uq" UNIQUE("tenant_id","code")
);
--> statement-breakpoint
CREATE TABLE "ingredient_price_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ingredient_id" uuid NOT NULL,
	"valid_from" date NOT NULL,
	"pack_price_halers" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ingredient_price_history_uq" UNIQUE("ingredient_id","valid_from")
);
--> statement-breakpoint
CREATE TABLE "ingredients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"unit" text NOT NULL,
	"pack_size" integer NOT NULL,
	"pack_price_halers" integer NOT NULL,
	"min_order_packs" integer DEFAULT 1 NOT NULL,
	"safety_stock" integer DEFAULT 0 NOT NULL,
	"allergens" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"storage" text DEFAULT 'DRY' NOT NULL,
	"is_purchased" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ingredients_tenant_code_uq" UNIQUE("tenant_id","code"),
	CONSTRAINT "ingredients_unit_ck" CHECK ("ingredients"."unit" in ('g', 'ml', 'pcs')),
	CONSTRAINT "ingredients_storage_ck" CHECK ("ingredients"."storage" in ('DRY', 'CHILLED', 'FROZEN'))
);
--> statement-breakpoint
CREATE TABLE "intermediates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"yield_g" integer NOT NULL,
	"mixer_resource_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "intermediates_tenant_code_uq" UNIQUE("tenant_id","code"),
	CONSTRAINT "intermediates_kind_ck" CHECK ("intermediates"."kind" in ('DOUGH', 'FILLING', 'TOPPING', 'STARTER'))
);
--> statement-breakpoint
CREATE TABLE "product_defaults" (
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"weekday" integer NOT NULL,
	"wave_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "product_defaults_product_id_weekday_wave_id_pk" PRIMARY KEY("product_id","weekday","wave_id")
);
--> statement-breakpoint
CREATE TABLE "product_price_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"valid_from" date NOT NULL,
	"price_halers" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_waves" (
	"tenant_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"wave_id" uuid NOT NULL,
	CONSTRAINT "product_waves_product_id_wave_id_pk" PRIMARY KEY("product_id","wave_id")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"weight_g" integer NOT NULL,
	"price_halers" integer NOT NULL,
	"vat_permille" integer DEFAULT 120 NOT NULL,
	"bake_program_id" uuid NOT NULL,
	"pieces_per_unit" integer NOT NULL,
	"labor_seconds" integer NOT NULL,
	"prep_labor_seconds" integer DEFAULT 0 NOT NULL,
	"prep_day_before" boolean DEFAULT false NOT NULL,
	"is_basic" boolean DEFAULT false NOT NULL,
	"fill_up_allowed" boolean DEFAULT false NOT NULL,
	"online_reservable" boolean DEFAULT true NOT NULL,
	"season_from" text,
	"season_to" text,
	"sort_order" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_tenant_code_uq" UNIQUE("tenant_id","code"),
	CONSTRAINT "products_category_ck" CHECK ("products"."category" in ('BREAD', 'ROLLS', 'SWEET', 'SEASONAL'))
);
--> statement-breakpoint
CREATE TABLE "recipe_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"owner_type" text NOT NULL,
	"owner_id" uuid NOT NULL,
	"component_type" text NOT NULL,
	"ingredient_id" uuid,
	"intermediate_id" uuid,
	"quantity" integer NOT NULL,
	"sort_order" integer NOT NULL,
	CONSTRAINT "recipe_lines_owner_type_ck" CHECK ("recipe_lines"."owner_type" in ('INTERMEDIATE', 'PRODUCT')),
	CONSTRAINT "recipe_lines_component_type_ck" CHECK ("recipe_lines"."component_type" in ('INGREDIENT', 'INTERMEDIATE')),
	CONSTRAINT "recipe_lines_component_fk_ck" CHECK (("recipe_lines"."component_type" = 'INGREDIENT' and "recipe_lines"."ingredient_id" is not null and "recipe_lines"."intermediate_id" is null) or ("recipe_lines"."component_type" = 'INTERMEDIATE' and "recipe_lines"."intermediate_id" is not null and "recipe_lines"."ingredient_id" is null))
);
--> statement-breakpoint
ALTER TABLE "customer_link_requests" ADD CONSTRAINT "customer_link_requests_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_link_requests" ADD CONSTRAINT "customer_link_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_link_requests" ADD CONSTRAINT "customer_link_requests_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD CONSTRAINT "tenant_settings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bake_programs" ADD CONSTRAINT "bake_programs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bake_programs" ADD CONSTRAINT "bake_programs_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_exceptions" ADD CONSTRAINT "calendar_exceptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickup_slots" ADD CONSTRAINT "pickup_slots_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waves" ADD CONSTRAINT "waves_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredient_price_history" ADD CONSTRAINT "ingredient_price_history_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredient_price_history" ADD CONSTRAINT "ingredient_price_history_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingredients" ADD CONSTRAINT "ingredients_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intermediates" ADD CONSTRAINT "intermediates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intermediates" ADD CONSTRAINT "intermediates_mixer_resource_id_resources_id_fk" FOREIGN KEY ("mixer_resource_id") REFERENCES "public"."resources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_defaults" ADD CONSTRAINT "product_defaults_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_defaults" ADD CONSTRAINT "product_defaults_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_defaults" ADD CONSTRAINT "product_defaults_wave_id_waves_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."waves"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_price_history" ADD CONSTRAINT "product_price_history_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_price_history" ADD CONSTRAINT "product_price_history_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_waves" ADD CONSTRAINT "product_waves_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_waves" ADD CONSTRAINT "product_waves_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_waves" ADD CONSTRAINT "product_waves_wave_id_waves_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."waves"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_bake_program_id_bake_programs_id_fk" FOREIGN KEY ("bake_program_id") REFERENCES "public"."bake_programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_ingredient_id_ingredients_id_fk" FOREIGN KEY ("ingredient_id") REFERENCES "public"."ingredients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_intermediate_id_intermediates_id_fk" FOREIGN KEY ("intermediate_id") REFERENCES "public"."intermediates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_lines_owner_idx" ON "recipe_lines" USING btree ("owner_type","owner_id");