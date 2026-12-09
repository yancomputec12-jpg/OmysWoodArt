// Selector de tamaño para el detalle del producto: una LISTA con cada medida disponible.
// Cada opción muestra: nombre (ej. "Para 4 personas"), medidas (largo × ancho × alto) y precio.
// Los tamaños vienen de la tabla "product_sizes" (Admin → Productos → Tamaños).
import { formatMoney } from './supabase-client.js';
import { h } from './dom.js';
import { t } from './i18n.js';
import { formatFtIn } from './units.js';

// Tamaños activos del producto, ordenados
export function sizeOptionsFor(product) {
  return (product.product_sizes || [])
    .filter(s => s.active !== false)
    .sort((a, b) => (a.sort_order - b.sort_order) || (Number(a.price) - Number(b.price)) || (a.id - b.id));
}

// Precio "Desde": el tamaño más barato, o el precio del producto si no tiene tamaños
export function fromPrice(product) {
  const sizes = product.sizeOptions || sizeOptionsFor(product);
  if (!sizes.length) return Number(product.price) || 0;
  return Math.min(...sizes.map(s => Number(s.price) || 0));
}

const isSafePhoto = (url) => typeof url === 'string' && /^(https:\/\/|assets\/)/i.test(url);

// Foto de la medida; si no tiene, la foto principal del producto
export function sizePhoto(size, product) {
  if (isSafePhoto(size?.image_url)) return size.image_url;
  return product?.images?.[0] || 'assets/hero-banner.jpg';
}

// "6' × 3' × 2' 6"" en pies y pulgadas (usa las medidas del producto si el tamaño no tiene alguna)
function dimensionsText(size, product) {
  const pick = (key) => formatFtIn(Number(size[key]) > 0 ? size[key] : product?.[key]);
  const l = pick('length_cm');
  const w = pick('width_cm');
  const hh = pick('height_cm');
  return l && w && hh ? `${l} × ${w} × ${hh}` : '';
}

// Crea la lista dentro de "container" y llama a onChange(size) al elegir.
export function renderSizePicker(container, sizes, onChange, product = null) {
  if (!container) return null;
  if (!sizes || sizes.length === 0) {
    container.hidden = true;
    container.replaceChildren();
    return null;
  }

  container.hidden = false;
  const list = h('div', { className: 'size-list', role: 'radiogroup', 'aria-label': t('size.title') });

  const select = (size, row) => {
    list.querySelectorAll('.size-option').forEach(b => {
      b.classList.toggle('active', b === row);
      b.setAttribute('aria-checked', b === row ? 'true' : 'false');
    });
    onChange(size);
  };

  const rows = sizes.map(size => {
    const dims = dimensionsText(size, product);
    const photo = h('img', { className: 'size-option-photo', src: sizePhoto(size, product), alt: '', loading: 'lazy' });
    photo.addEventListener('error', () => { photo.src = 'assets/hero-banner.jpg'; }, { once: true });

    const row = h('button', { type: 'button', className: 'size-option', role: 'radio', 'aria-checked': 'false' },
      h('span', { className: 'size-option-media' },
        photo,
        h('span', { className: 'size-option-check', 'aria-hidden': 'true' }, '✓')
      ),
      h('span', { className: 'size-option-info' },
        h('span', { className: 'size-option-label' }, size.label),
        dims && h('span', { className: 'size-option-dims' }, dims),
        h('span', { className: 'size-option-price' }, `$${formatMoney(size.price)}`)
      )
    );
    row.addEventListener('click', () => select(size, row));
    return row;
  });

  list.append(...rows);
  container.replaceChildren(
    h('h3', { className: 'product-modal-section-title' }, t('size.title')),
    sizes.length > 1 && h('p', { className: 'size-hint' }, t('size.hint').replace('{n}', String(sizes.length))),
    list
  );

  select(sizes[0], rows[0]);
  return sizes[0];
}
