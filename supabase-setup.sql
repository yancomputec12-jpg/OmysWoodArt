-- ============================================================
-- Omy's Wood Art — INSTALACIÓN COMPLETA DE SUPABASE
-- ============================================================
-- Cómo usarlo:
--   1. Supabase → tu proyecto → SQL Editor → New query
--   2. Pega TODO este archivo y pulsa "Run"
--   Se puede ejecutar varias veces sin problema: no borra tus datos.
--
-- Después, todo se edita en Supabase → Table Editor:
--   products        → productos (nombre, precio, descripción, fotos, medidas)
--   paints          → pinturas / acabados (nombre, color, precio extra)
--   product_paints  → qué pinturas tiene cada producto (opcional)
--   categories      → categorías
--   municipalities  → precio base de entrega por municipio
--   delivery_settings → recargos de envío
-- Ver SUPABASE.md para la guía paso a paso.
-- ============================================================


-- ============================================================
-- 1. TABLAS
-- ============================================================

create table if not exists public.admins (
  id bigserial primary key,
  user_id uuid unique references auth.users(id) on delete cascade,
  email text unique not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id bigserial primary key,
  name text not null,
  slug text unique not null default '',
  description text default '',
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id bigserial primary key,
  category_id bigint references public.categories(id) on delete set null,
  slug text unique not null default '',
  name text not null,
  description text default '',
  price numeric(12,2) not null default 0,
  currency text not null default 'USD',
  wood_type text default '',
  dimensions text default '',
  lead_time_days int default 14,
  featured boolean not null default false,
  is_new boolean not null default false,      -- sale en "Productos más recientes"
  is_popular boolean not null default false,  -- sale en "Los más populares"
  active boolean not null default true,
  sort_order int not null default 0,
  images text[] default array[]::text[],
  weight_kg numeric(10,2) not null default 1,
  length_cm numeric(10,2) not null default 30,
  width_cm numeric(10,2) not null default 20,
  height_cm numeric(10,2) not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Pinturas / acabados disponibles
create table if not exists public.paints (
  id bigserial primary key,
  name text not null,
  color_hex text not null default '#C8A27A',
  extra_price numeric(12,2) not null default 0,
  description text default '',
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- Tamaños de un producto (ej. mesa para 4 y para 8 personas), cada uno con su precio y medidas.
-- Si un producto NO tiene tamaños, se usa el precio y las medidas del producto.
create table if not exists public.product_sizes (
  id bigserial primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  label text not null,
  price numeric(12,2) not null default 0,
  length_cm numeric(10,2),
  width_cm numeric(10,2),
  height_cm numeric(10,2),
  weight_kg numeric(10,2),
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- Qué pinturas ofrece cada producto.
-- Si un producto NO tiene filas aquí, se le ofrecen TODAS las pinturas activas.
create table if not exists public.product_paints (
  product_id bigint not null references public.products(id) on delete cascade,
  paint_id bigint not null references public.paints(id) on delete cascade,
  primary key (product_id, paint_id)
);

create table if not exists public.municipalities (
  id bigserial primary key,
  name text unique not null,
  region text not null,
  base_price numeric(12,2) not null default 0,
  active boolean not null default true,
  sort_order int not null default 0
);

create table if not exists public.delivery_settings (
  id bigserial primary key,
  key text unique not null,
  value text not null default '',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.testimonials (
  id bigserial primary key,
  name text not null,
  text text not null,
  project text default '',
  rating int not null default 5 check (rating between 1 and 5),
  storage_path text default '',
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.site_content (
  id bigserial primary key,
  key text unique not null,
  value jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.leads (
  id bigserial primary key,
  name text not null,
  email text default '',
  phone text default '',
  message text default '',
  product_id bigint references public.products(id) on delete set null,
  municipality_id bigint references public.municipalities(id) on delete set null,
  status text not null default 'nuevo',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id bigserial primary key,
  customer_name text not null,
  customer_phone text not null,
  notes text default '',
  municipality_id bigint references public.municipalities(id) on delete set null,
  subtotal numeric(12,2) not null default 0,
  shipping_cost numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  status text not null default 'pendiente',
  admin_notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id bigserial primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  product_id bigint references public.products(id) on delete set null,
  product_name text not null,
  paint_id bigint references public.paints(id) on delete set null,
  paint_name text not null default '',
  unit_price numeric(12,2) not null default 0,
  qty int not null default 1,
  created_at timestamptz not null default now()
);


-- ============================================================
-- 2. COLUMNAS NUEVAS (para bases de datos creadas con versiones anteriores)
-- ============================================================
alter table public.products add column if not exists weight_kg numeric(10,2) not null default 1;
alter table public.products add column if not exists length_cm numeric(10,2) not null default 30;
alter table public.products add column if not exists width_cm  numeric(10,2) not null default 20;
alter table public.products add column if not exists height_cm numeric(10,2) not null default 10;
alter table public.products alter column slug set default '';
alter table public.products add column if not exists is_new boolean not null default false;
alter table public.products add column if not exists is_popular boolean not null default false;
alter table public.categories add column if not exists description text default '';
alter table public.categories alter column slug set default '';
alter table public.order_items add column if not exists paint_id bigint references public.paints(id) on delete set null;
alter table public.order_items add column if not exists paint_name text not null default '';
alter table public.order_items add column if not exists size_id bigint references public.product_sizes(id) on delete set null;
alter table public.order_items add column if not exists size_name text not null default '';
alter table public.paints add column if not exists image_url text not null default '';  -- foto de la pintura / marca
alter table public.product_sizes add column if not exists image_url text not null default '';  -- foto de cada medida
create index if not exists idx_product_sizes_product on public.product_sizes(product_id);
alter table public.leads alter column status set default 'nuevo';
update public.leads set status = 'nuevo' where status = 'new';

create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_created_at on public.orders(created_at desc);
create index if not exists idx_order_items_order_id on public.order_items(order_id);
create index if not exists idx_product_paints_paint on public.product_paints(paint_id);


-- ============================================================
-- 3. FUNCIONES Y TRIGGERS
-- ============================================================

-- ¿El usuario actual es administrador?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where user_id = auth.uid() and active = true
  );
$$;

-- Genera el "slug" automáticamente si lo dejas vacío en el Table Editor
create or replace function public.set_slug()
returns trigger
language plpgsql
as $$
begin
  if new.slug is null or btrim(new.slug) = '' then
    new.slug := trim(both '-' from regexp_replace(
      lower(translate(coalesce(new.name, 'item'), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')),
      '[^a-z0-9]+', '-', 'g'
    )) || '-' || new.id;
  end if;
  return new;
end;
$$;

-- Actualiza updated_at en cada edición
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists products_set_slug on public.products;
create trigger products_set_slug before insert or update on public.products
  for each row execute function public.set_slug();

drop trigger if exists categories_set_slug on public.categories;
create trigger categories_set_slug before insert or update on public.categories
  for each row execute function public.set_slug();

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();


-- ============================================================
-- 4. SEGURIDAD (Row Level Security)
-- ============================================================
alter table public.admins enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.paints enable row level security;
alter table public.product_paints enable row level security;
alter table public.product_sizes enable row level security;
alter table public.municipalities enable row level security;
alter table public.delivery_settings enable row level security;
alter table public.testimonials enable row level security;
alter table public.site_content enable row level security;
alter table public.leads enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Lectura pública (solo filas activas)
drop policy if exists "Public can read active categories" on public.categories;
create policy "Public can read active categories" on public.categories for select using (active = true);
drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products" on public.products for select using (active = true);
drop policy if exists "Public can read active paints" on public.paints;
create policy "Public can read active paints" on public.paints for select using (active = true);
drop policy if exists "Public can read product_paints" on public.product_paints;
create policy "Public can read product_paints" on public.product_paints for select using (true);
drop policy if exists "Public can read active product_sizes" on public.product_sizes;
create policy "Public can read active product_sizes" on public.product_sizes for select using (active = true);
drop policy if exists "Public can read active municipalities" on public.municipalities;
create policy "Public can read active municipalities" on public.municipalities for select using (active = true);
drop policy if exists "Public can read active delivery_settings" on public.delivery_settings;
create policy "Public can read active delivery_settings" on public.delivery_settings for select using (active = true);
drop policy if exists "Public can read active testimonials" on public.testimonials;
create policy "Public can read active testimonials" on public.testimonials for select using (active = true);
drop policy if exists "Public can read active site_content" on public.site_content;
create policy "Public can read active site_content" on public.site_content for select using (active = true);

-- Los leads contienen datos personales: el público solo puede ENVIAR, nunca leer
drop policy if exists "Public can read active leads" on public.leads;
drop policy if exists "Public can insert leads" on public.leads;
create policy "Public can insert leads" on public.leads for insert with check (true);

-- Los visitantes pueden ENVIAR reseñas, pero siempre ocultas: el admin las aprueba
drop policy if exists "Public can submit testimonials" on public.testimonials;
create policy "Public can submit testimonials" on public.testimonials for insert
  with check (active = false and char_length(text) between 10 and 600 and char_length(name) between 1 and 80);

-- Administradores: acceso completo
do $$
declare t text;
begin
  foreach t in array array['admins','categories','products','paints','product_paints','product_sizes','municipalities',
                           'delivery_settings','testimonials','site_content','leads','orders','order_items']
  loop
    execute format('drop policy if exists "Admins full access to %1$s" on public.%1$I', t);
    execute format('create policy "Admins full access to %1$s" on public.%1$I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;


-- ============================================================
-- 4b. PERMISOS DE ACCESO (necesario en proyectos nuevos de Supabase,
--     que no exponen las tablas automáticamente). RLS sigue limitando
--     qué filas puede ver o cambiar cada quien.
-- ============================================================
grant usage on schema public to anon, authenticated, service_role;

-- Visitantes (página pública): leer catálogo y enviar cotizaciones
grant select on public.categories, public.products, public.paints, public.product_paints, public.product_sizes,
                public.municipalities, public.delivery_settings, public.testimonials,
                public.site_content
  to anon, authenticated;
grant insert on public.leads to anon, authenticated;
grant insert on public.testimonials to anon, authenticated;  -- "Deja tu reseña" (queda oculta)

-- Administradores (sesión iniciada en /admin): RLS solo les deja si están en "admins"
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Funciones del servidor (create-order)
grant all on all tables in schema public to service_role;

grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;


-- ============================================================
-- 5. ALMACENAMIENTO DE IMÁGENES (Storage)
-- ============================================================
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('site-assets', 'site-assets', true) on conflict (id) do nothing;

drop policy if exists "Public read product-images" on storage.objects;
create policy "Public read product-images" on storage.objects for select using (bucket_id = 'product-images');
drop policy if exists "Public read site-assets" on storage.objects;
create policy "Public read site-assets" on storage.objects for select using (bucket_id = 'site-assets');
drop policy if exists "Admins write product-images" on storage.objects;
create policy "Admins write product-images" on storage.objects for all
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "Admins write site-assets" on storage.objects;
create policy "Admins write site-assets" on storage.objects for all
  using (bucket_id = 'site-assets' and public.is_admin())
  with check (bucket_id = 'site-assets' and public.is_admin());


-- ============================================================
-- 6. DATOS INICIALES (solo se insertan si no existen)
-- ============================================================

-- Ajustes de envío (edítalos en delivery_settings o en Admin → Envío)
insert into public.delivery_settings (key, value) values
  ('weight_surcharge_per_kg', '0'),
  ('size_surcharge_per_cm3', '0'),
  ('min_delivery', '0'),
  ('free_delivery_over', '0')
on conflict (key) do nothing;

-- Pinturas de ejemplo (cámbialas a tu gusto; solo se crean si la tabla está vacía)
insert into public.paints (name, color_hex, extra_price, sort_order)
select * from (values
  ('Natural (sin pintar)', '#C8A27A', 0::numeric, 1),
  ('Roble claro',          '#B98A55', 0::numeric, 2),
  ('Nogal',                '#5C3A1E', 0::numeric, 3),
  ('Caoba',                '#6B2A1A', 25::numeric, 4),
  ('Blanco',               '#F4F1EA', 35::numeric, 5),
  ('Negro mate',           '#1E1E1E', 35::numeric, 6)
) as v(name, color_hex, extra_price, sort_order)
where not exists (select 1 from public.paints);

-- Categoría y producto de ejemplo (puedes editarlos o borrarlos)
insert into public.categories (name, slug, description, sort_order)
values ('Muebles a Medida', 'muebles-a-medida', 'Muebles personalizados hechos a mano', 1)
on conflict (slug) do nothing;

insert into public.products (name, slug, description, price, images, category_id, featured, sort_order,
                             weight_kg, length_cm, width_cm, height_cm)
select 'Mesa de Comedor Roble', 'mesa-comedor-roble',
       'Mesa de comedor artesanal en roble macizo, hecha a mano con acabado natural. Dimensiones personalizables. Ideal para 6-8 personas.',
       1250.00, array['assets/hero-banner.jpg'], c.id, true, 1, 25, 180, 90, 75
from public.categories c
where c.slug = 'muebles-a-medida'
on conflict (slug) do nothing;

-- Municipios de Puerto Rico (78). Edita base_price en la tabla municipalities.
insert into public.municipalities (name, region, base_price, sort_order) values
('Adjuntas','Central',0,1),('Aguada','Oeste',0,2),('Aguadilla','Oeste',0,3),('Aguas Buenas','Central',0,4),('Aibonito','Sur',0,5),('Añasco','Oeste',0,6),('Arecibo','Norte',0,7),('Arroyo','Sur',0,8),('Barceloneta','Norte',0,9),('Barranquitas','Central',0,10),
('Bayamón','Metro',0,11),('Cabo Rojo','Oeste',0,12),('Caguas','Central',0,13),('Camuy','Norte',0,14),('Canóvanas','Este',0,15),('Carolina','Metro',0,16),('Cataño','Metro',0,17),('Cayey','Central',0,18),('Ceiba','Este',0,19),('Ciales','Central',0,20),
('Cidra','Central',0,21),('Coamo','Sur',0,22),('Comerío','Central',0,23),('Corozal','Central',0,24),('Culebra','Este',0,25),('Dorado','Norte',0,26),('Fajardo','Este',0,27),('Florida','Norte',0,28),('Guánica','Sur',0,29),('Guayama','Sur',0,30),
('Guayanilla','Sur',0,31),('Guaynabo','Metro',0,32),('Gurabo','Central',0,33),('Hatillo','Norte',0,34),('Hormigueros','Oeste',0,35),('Humacao','Este',0,36),('Isabela','Oeste',0,37),('Jayuya','Central',0,38),('Juana Díaz','Sur',0,39),('Juncos','Central',0,40),
('Lajas','Oeste',0,41),('Lares','Oeste',0,42),('Las Marías','Oeste',0,43),('Las Piedras','Este',0,44),('Loíza','Metro',0,45),('Luquillo','Este',0,46),('Manatí','Norte',0,47),('Maricao','Oeste',0,48),('Maunabo','Este',0,49),('Mayagüez','Oeste',0,50),
('Moca','Oeste',0,51),('Morovis','Norte',0,52),('Naguabo','Este',0,53),('Naranjito','Central',0,54),('Orocovis','Central',0,55),('Patillas','Sur',0,56),('Peñuelas','Sur',0,57),('Ponce','Sur',0,58),('Quebradillas','Norte',0,59),('Rincón','Oeste',0,60),
('Río Grande','Este',0,61),('Sabana Grande','Oeste',0,62),('Salinas','Sur',0,63),('San Germán','Oeste',0,64),('San Juan','Metro',0,65),('San Lorenzo','Este',0,66),('San Sebastián','Oeste',0,67),('Santa Isabel','Sur',0,68),('Toa Alta','Metro',0,69),('Toa Baja','Metro',0,70),
('Trujillo Alto','Metro',0,71),('Utuado','Central',0,72),('Vega Alta','Norte',0,73),('Vega Baja','Norte',0,74),('Vieques','Este',0,75),('Villalba','Central',0,76),('Yabucoa','Este',0,77),('Yauco','Sur',0,78)
on conflict (name) do nothing;


-- ============================================================
-- 7. TU USUARIO ADMINISTRADOR (hazlo una sola vez)
-- ============================================================
-- a) Supabase → Authentication → Users → "Add user" (correo + contraseña)
-- b) Quita los dos guiones (--) de las 3 líneas de abajo, pon TU correo y ejecútalas:
--
-- insert into public.admins (user_id, email)
-- select id, email from auth.users where email = 'TU_CORREO@gmail.com'
-- on conflict (email) do nothing;
