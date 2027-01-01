CREATE TABLE IF NOT EXISTS admins (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id BIGINT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS admin_sessions_expiry_idx ON admin_sessions(expires_at);
CREATE TABLE IF NOT EXISTS wilayas (
  code CHAR(2) PRIMARY KEY,
  name_ar TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS communes (
  id BIGSERIAL PRIMARY KEY,
  wilaya_code CHAR(2) NOT NULL REFERENCES wilayas(code) ON DELETE CASCADE,
  name_ar TEXT NOT NULL,
  UNIQUE(wilaya_code, name_ar)
);
CREATE INDEX IF NOT EXISTS communes_wilaya_idx ON communes(wilaya_code, name_ar);
CREATE TABLE IF NOT EXISTS delivery_rates (
  id BIGSERIAL PRIMARY KEY,
  wilaya_code CHAR(2) NOT NULL REFERENCES wilayas(code) ON DELETE CASCADE,
  commune_name TEXT NOT NULL DEFAULT '',
  home_price INTEGER,
  office_price INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(wilaya_code, commune_name),
  CHECK (home_price IS NULL OR home_price >= 0),
  CHECK (office_price IS NULL OR office_price >= 0)
);
CREATE TABLE IF NOT EXISTS products (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'عام',
  price INTEGER NOT NULL CHECK (price >= 0),
  compare_at_price INTEGER,
  stock INTEGER,
  colors JSONB NOT NULL DEFAULT '[]'::jsonb,
  option_groups JSONB NOT NULL DEFAULT '[]'::jsonb,
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  offers JSONB NOT NULL DEFAULT '[]'::jsonb,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS products_active_idx ON products(active, featured, created_at DESC);
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock INTEGER;
ALTER TABLE products ADD COLUMN IF NOT EXISTS option_groups JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS translations JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE TABLE IF NOT EXISTS store_analytics_events (
  id BIGSERIAL PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('page_view','product_view')),
  source TEXT NOT NULL DEFAULT 'direct',
  page_path TEXT NOT NULL DEFAULT '/',
  product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS store_analytics_created_idx ON store_analytics_events(created_at DESC);
CREATE INDEX IF NOT EXISTS store_analytics_source_idx ON store_analytics_events(source,created_at DESC);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS promo_code TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0;

-- Customer reviews are moderated before publication. NULL product_id means a store-level review.
CREATE TABLE IF NOT EXISTS product_reviews (
  id BIGSERIAL PRIMARY KEY,
  product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  moderated_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS product_reviews_public_idx ON product_reviews(product_id, approved, created_at DESC);
CREATE INDEX IF NOT EXISTS product_reviews_pending_idx ON product_reviews(approved, created_at DESC);
CREATE TABLE IF NOT EXISTS media (
  id BIGSERIAL PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  order_no TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  wilaya_code CHAR(2) NOT NULL,
  wilaya_name TEXT NOT NULL,
  commune_name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  delivery_type TEXT NOT NULL CHECK (delivery_type IN ('home','office')),
  subtotal INTEGER NOT NULL,
  shipping_cost INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  items JSONB NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders(created_at DESC);
CREATE TABLE IF NOT EXISTS telegram_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  bot_token_enc TEXT,
  owner_chat_id TEXT,
  brother_chat_id TEXT,
  notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS group_chat_id TEXT;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS owner_user_id TEXT;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS brother_user_id TEXT;
INSERT INTO telegram_config(id) VALUES (1) ON CONFLICT (id) DO NOTHING;
CREATE TABLE IF NOT EXISTS notification_logs (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT REFERENCES orders(id) ON DELETE SET NULL,
  recipient TEXT,
  event TEXT NOT NULL,
  status TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS store_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO store_settings(key,value) VALUES
 ('hero_title','"إكسسوارات هاتفك.. بلمسة مختلفة"'::jsonb),
 ('hero_subtitle','"اكتشف أحدث الإكسسوارات والعروض المختارة لك"'::jsonb),
 ('announcement_messages','["عروض جديدة كل أسبوع","التوصيل متاح عبر 58 ولاية","اطلب بسهولة والدفع عند الاستلام حسب توفر الخدمة"]'::jsonb),
 ('hero_slides','[]'::jsonb),
 ('store_name','"SACI ACCESSOIRES"'::jsonb),
 ('store_description','"كل ما يحتاجه هاتفك في مكان واحد"'::jsonb)
ON CONFLICT (key) DO NOTHING;


-- SACI V3.2 commerce extensions: promo codes and landing pages.
CREATE TABLE IF NOT EXISTS promo_codes (
 id BIGSERIAL PRIMARY KEY, code TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '',
 discount_type TEXT NOT NULL CHECK (discount_type IN ('percent','fixed')),
 discount_value INTEGER NOT NULL CHECK (discount_value > 0), minimum_subtotal INTEGER NOT NULL DEFAULT 0 CHECK (minimum_subtotal >= 0),
 active BOOLEAN NOT NULL DEFAULT TRUE, starts_at TIMESTAMPTZ, expires_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS landing_pages (
 id BIGSERIAL PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, headline TEXT NOT NULL DEFAULT '',
 description TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '', highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
 product_id BIGINT REFERENCES products(id) ON DELETE SET NULL, cta_text TEXT NOT NULL DEFAULT 'اطلب الآن',
 active BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS landing_pages_active_idx ON landing_pages(active,slug);
ALTER TABLE landing_pages ADD COLUMN IF NOT EXISTS design JSONB NOT NULL DEFAULT '{}'::jsonb;
