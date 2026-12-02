# Guía de Supabase — Omy's Wood Art

Todo lo que se vende en la página (productos, precios, pinturas, categorías, envío) se maneja **en Supabase**. Cuando cambias algo ahí, la página lo muestra al recargar. No hay que tocar el código.

---

## Parte 1: instalación (una sola vez)

### 1. Crear la base de datos
1. Entra a https://supabase.com/dashboard y abre tu proyecto (o crea uno nuevo, región **East US**).
2. En el menú izquierdo: **SQL Editor** → **New query**.
3. Abre el archivo `supabase-setup.sql`, copia **todo** su contenido y pégalo.
4. Pulsa **Run**. Debe decir *Success*.

Se puede ejecutar otra vez cuando quieras: no borra tus productos.

### 2. Conectar la página
1. En Supabase: **Project Settings → API**.
2. Copia la **Project URL** y la clave **anon public** (nunca la `service_role`).
3. En la carpeta del sitio, copia `config.example.js` como `config.js` y pega esos dos valores:
   ```js
   window.SUPABASE_CONFIG = {
     url: 'https://xxxxxxxx.supabase.co',
     anonKey: 'eyJhbGciOi...'
   };
   ```

### 3. Publicar las funciones de pedidos y envío
En una terminal, dentro de la carpeta del sitio:
```
npx supabase login
npx supabase link --project-ref TU_PROJECT_REF
npx supabase functions deploy calculate-shipping --no-verify-jwt
npx supabase functions deploy create-order --no-verify-jwt
```
`TU_PROJECT_REF` es el código de tu URL (`https://TU_PROJECT_REF.supabase.co`).
`--no-verify-jwt` es necesario con las claves nuevas (`sb_publishable_...`); las funciones
validan todo por su cuenta (precios, teléfono, límite de pedidos).
Si sale un error que menciona Docker, repite el `deploy` añadiendo `--use-api` al final.

### 4. Crear tu usuario de administrador (para /admin)
1. **Authentication → Users → Add user → Create new user**: tu correo, una contraseña y marca **Auto Confirm User**.
2. En **SQL Editor** ejecuta esto, poniendo tu correo:
   ```sql
   insert into public.admins (user_id, email)
   select id, email from auth.users where email = 'TU_CORREO@gmail.com'
   on conflict (email) do nothing;
   ```

---

## Parte 2: editar el día a día (Table Editor)

En el menú izquierdo: **Table Editor**. Doble clic en una celda para editarla y luego **Save**.

### Productos → tabla `products`
| Columna | Qué es |
|---|---|
| `name` | Nombre del producto |
| `price` | Precio base (sin pintura). Ej: `1250` |
| `description` | Descripción que ve el cliente |
| `category_id` | Categoría (al hacer clic te deja escogerla de la lista) |
| `images` | Fotos (ver abajo) |
| `active` | `true` = se ve en la página · `false` = oculto |
| `sort_order` | Orden en el catálogo (1 sale primero) |
| `weight_kg`, `length_cm`, `width_cm`, `height_cm` | Peso y medidas, para calcular el envío |
| `slug` | **Déjalo vacío**: se crea solo |

**Producto nuevo:** botón **Insert → Insert row**, llena `name`, `price`, `category_id` e `images`, y guarda.

**Fotos de productos:**
1. **Storage → product-images → Upload file** y sube la foto.
2. Clic en la foto → **Get URL** (o *Copy URL*).
3. En la columna `images` del producto escribe las direcciones entre corchetes y comillas:
   ```
   ["https://xxxx.supabase.co/storage/v1/object/public/product-images/mesa.jpg"]
   ```
   Varias fotos, separadas por coma (la primera es la principal):
   ```
   ["https://.../mesa1.jpg", "https://.../mesa2.jpg"]
   ```

### Pinturas / acabados → tabla `paints`
| Columna | Qué es |
|---|---|
| `name` | Nombre: "Nogal", "Blanco", "Caoba"… |
| `color_hex` | Color de la bolita que ve el cliente, formato `#RRGGBB`. Ej: `#5C3A1E` |
| `extra_price` | Cuánto **suma** al precio del producto. `0` = sin costo extra |
| `description` | Texto opcional (aparece al pasar el ratón) |
| `active` | `false` para dejar de ofrecerla |
| `sort_order` | Orden en que aparecen |

El cliente ve el precio final (producto + pintura) y el pedido se cobra con ese precio, calculado siempre en el servidor con lo que diga Supabase.

### Qué pinturas tiene cada producto → tabla `product_paints`
- **Si un producto no tiene filas aquí, se le ofrecen TODAS las pinturas activas.**
- Para limitar un producto a ciertas pinturas, inserta una fila por cada pintura permitida (`product_id` + `paint_id`).
- Para no ofrecer pintura en ningún producto, pon `active = false` en todas las filas de `paints`.

### Categorías → tabla `categories`
`name`, `active` y `sort_order`. Deja `slug` vacío.

### Envío
- **`municipalities`**: `base_price` = precio de entrega a ese municipio; `active = false` = no entregas ahí.
- **`delivery_settings`** (el `value` es un número):
  - `weight_surcharge_per_kg`: $ extra por cada kg
  - `size_surcharge_per_cm3`: $ extra por cm³ (números muy pequeños, ej. `0.0001`)
  - `min_delivery`: envío mínimo
  - `free_delivery_over`: envío gratis si el pedido pasa de esta cantidad (`0` = nunca)

### Pedidos y cotizaciones
- Tablas `orders` y `order_items` (la pintura elegida aparece en `paint_name`).
- Tabla `leads`: las cotizaciones.
- Más cómodo en la página **/admin**.

### Testimonios → tabla `testimonials`
`name`, `text`, `project`, `rating` (1 a 5) y `active`.
