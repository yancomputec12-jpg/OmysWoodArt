// Filas horizontales de la página principal:
// "Productos más recientes" (is_new) y "Los más populares" (is_popular).
// Se marcan en Admin → Productos con las preguntas Sí / No.
import { formatMoney } from './supabase-client.js';
import { h, img } from './dom.js';
import { openProductModal } from './product-modal.js';
import { t } from './i18n.js';
import { fromPrice } from './size-picker.js';

const MAX_PER_ROW = 12;

function featuredCard(product) {
  const card = h('button', { type: 'button', className: 'featured-card', 'aria-label': `${t('catalog.view')} ${product.name}` },
    h('span', { className: 'featured-card-media' },
      img(product.images?.[0] || 'assets/hero-banner.jpg', product.name, 'featured-card-img')
    ),
    h('span', { className: 'featured-card-name' }, product.name),
    h('span', { className: 'featured-card-price' }, `${t('catalog.from')} $${formatMoney(fromPrice(product))}`)
  );
  card.addEventListener('click', () => openProductModal(product));
  return card;
}

function fillRow(sectionId, products) {
  const section = document.getElementById(sectionId);
  if (!section) return;
  const row = section.querySelector('.featured-row');

  // Sin productos marcados: la sección no se muestra
  section.hidden = products.length === 0;
  row.replaceChildren(...products.slice(0, MAX_PER_ROW).map(featuredCard));
}

export function renderFeatured(allProducts) {
  const byNewest = (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''));
  fillRow('recientes', allProducts.filter(p => p.is_new).sort(byNewest));
  fillRow('populares', allProducts.filter(p => p.is_popular));

  // La sección completa solo aparece si hay al menos un producto destacado
  const wrapper = document.getElementById('destacados');
  if (wrapper) {
    wrapper.hidden = ['recientes', 'populares'].every(id => document.getElementById(id)?.hidden);
  }
}
