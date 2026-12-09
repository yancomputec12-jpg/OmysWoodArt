// Catálogo: TODO (productos, precios, categorías, pinturas, municipios) viene de Supabase.
// Para cambiar algo, edítalo en Supabase → Table Editor. Ver SUPABASE.md.
import supabase, { formatMoney } from './supabase-client.js';
import { h, img } from './dom.js';
import { openProductModal, setMunicipalities } from './product-modal.js';
import { renderFeatured } from './featured.js';
import { sizeOptionsFor, fromPrice } from './size-picker.js';
import { t } from './i18n.js';

let allProducts = [];

async function loadCategories() {
  try {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name')
      .eq('active', true)
      .order('sort_order', { ascending: true });
    if (error) throw error;

    const filterSelect = document.getElementById('category-filter');
    if (!filterSelect) return;
    (data || []).forEach(cat => {
      filterSelect.append(h('option', { value: String(cat.id) }, cat.name));
    });
  } catch (error) {
    console.error('Error loading categories:', error);
  }
}

async function loadMunicipalities() {
  try {
    const { data, error } = await supabase
      .from('municipalities')
      .select('id, name, region, base_price')
      .eq('active', true)
      .order('name', { ascending: true });
    if (error) throw error;
    setMunicipalities(data || []);
  } catch (error) {
    console.error('Error loading municipalities:', error);
    setMunicipalities([]);
  }
}

// Pinturas activas (tabla paints). image_url = foto de la pintura (si la columna aún no existe, carga sin ella)
async function loadPaints() {
  const query = (fields) => supabase.from('paints').select(fields)
    .eq('active', true)
    .order('sort_order', { ascending: true });
  try {
    let result = await query('id, name, extra_price, description, image_url');
    if (result.error && /image_url/.test(result.error.message || '')) {
      result = await query('id, name, extra_price, description');
    }
    if (result.error) throw result.error;
    return result.data || [];
  } catch (error) {
    console.error('Error loading paints:', error);
    return [];
  }
}

// Si el producto tiene pinturas asignadas en product_paints, solo esas; si no, todas las activas
function paintOptionsFor(product, paints) {
  const assigned = (product.product_paints || []).map(pp => String(pp.paint_id));
  return assigned.length ? paints.filter(p => assigned.includes(String(p.id))) : paints;
}

const PRODUCT_FIELDS = `
  id, name, description, price, images, active, created_at,
  weight_kg, length_cm, width_cm, height_cm,
  categories:category_id (id, name),
  product_paints ( paint_id )`;

function queryProducts(fields) {
  return supabase
    .from('products')
    .select(fields)
    .eq('active', true)
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true }); // mismo "Orden": primero el que se creó antes
}

const SIZE_COLS = 'id, label, price, length_cm, width_cm, height_cm, weight_kg, active, sort_order';

async function loadProducts() {
  try {
    // Se intenta con todo; si la BD aún no tiene fotos de medidas, tamaños o "nuevo/popular", se carga sin eso
    const attempts = [
      `${PRODUCT_FIELDS}, is_new, is_popular, product_sizes ( ${SIZE_COLS}, image_url )`,
      `${PRODUCT_FIELDS}, is_new, is_popular, product_sizes ( ${SIZE_COLS} )`,
      `${PRODUCT_FIELDS}, is_new, is_popular`,
      PRODUCT_FIELDS
    ];
    const [paints, firstTry] = await Promise.all([loadPaints(), queryProducts(attempts[0])]);

    let result = firstTry;
    for (let i = 1; result.error && /product_sizes|image_url|is_new|is_popular/.test(result.error.message || '') && i < attempts.length; i++) {
      result = await queryProducts(attempts[i]);
    }

    if (result.error) throw result.error;
    allProducts = (result.data || []).map(p => ({
      ...p,
      paintOptions: paintOptionsFor(p, paints),
      sizeOptions: sizeOptionsFor(p)
    }));
  } catch (error) {
    console.error('Error loading products:', error);
    allProducts = [];
  }
  renderFeatured(allProducts);
  renderProducts();
}

function showEmpty(show) {
  const grid = document.getElementById('catalog-grid');
  const emptyDiv = document.getElementById('catalog-empty');
  if (show && grid) grid.replaceChildren();
  if (emptyDiv) emptyDiv.style.display = show ? 'block' : 'none';
}

function renderCard(product) {
  const imageUrl = product.images?.[0] || 'assets/hero-banner.jpg';
  const categoryName = product.categories ? product.categories.name : '';
  const status = product.active ? t('catalog.available') : t('catalog.soldout');

  const addBtn = h('button', { className: 'btn btn-add-cart', type: 'button' }, t('catalog.add'));
  addBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    // Si hay tamaños o pinturas para elegir, se abre el detalle para escoger
    if (product.sizeOptions?.length || product.paintOptions?.length) {
      openProductModal(product);
    } else if (window.Cart?.addItem) {
      window.Cart.addItem(product, null);
    }
  });

  const description = String(product.description || '').trim();

  const card = h('div', { className: 'card catalog-card scroll-reveal' },
    h('div', { className: 'catalog-media' },
      img(imageUrl, product.name, 'catalog-image'),
      h('span', { className: 'catalog-status' + (product.active ? '' : ' is-soldout') }, status)
    ),
    h('div', { className: 'catalog-info' },
      categoryName ? h('div', { className: 'catalog-meta' }, categoryName) : null,
      h('div', { className: 'catalog-name' }, product.name),
      description ? h('p', { className: 'catalog-desc' }, description) : null,
      h('div', { className: 'catalog-price' }, `${t('catalog.from')} $${formatMoney(fromPrice(product))}`)
    ),
    addBtn
  );
  card.addEventListener('click', () => openProductModal(product));
  return card;
}

function renderProducts() {
  const grid = document.getElementById('catalog-grid');
  const searchInput = document.getElementById('search-input');
  const categoryFilter = document.getElementById('category-filter');
  if (!grid) return;

  const searchTerm = (searchInput?.value || '').trim().toLowerCase();
  const selectedCategory = categoryFilter?.value || '';

  const filtered = allProducts.filter(product => {
    const matchesSearch = String(product.name || '').toLowerCase().includes(searchTerm);
    const matchesCategory = !selectedCategory ||
      (product.categories && String(product.categories.id) === selectedCategory);
    return matchesSearch && matchesCategory;
  });

  if (filtered.length === 0) {
    showEmpty(true);
    return;
  }

  showEmpty(false);
  grid.replaceChildren(...filtered.map(renderCard));
}

function init() {
  loadCategories().then(loadProducts);
  loadMunicipalities();

  const searchInput = document.getElementById('search-input');
  const categoryFilter = document.getElementById('category-filter');
  if (searchInput) searchInput.addEventListener('input', renderProducts);
  if (categoryFilter) categoryFilter.addEventListener('change', renderProducts);

  // Al cambiar de idioma, volver a dibujar las tarjetas con los textos traducidos
  document.addEventListener('langchange', () => {
    renderFeatured(allProducts);
    renderProducts();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
