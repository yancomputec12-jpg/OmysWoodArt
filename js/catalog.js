// Catálogo: TODO (productos, precios, categorías, pinturas, municipios) viene de Supabase.
// Para cambiar algo, edítalo en Supabase → Table Editor. Ver SUPABASE.md.
import supabase, { formatMoney } from './supabase-client.js';
import { h, img } from './dom.js';
import { openProductModal, setMunicipalities } from './product-modal.js';
import { renderFeatured } from './featured.js';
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

// Pinturas activas (tabla paints)
async function loadPaints() {
  try {
    const { data, error } = await supabase
      .from('paints')
      .select('id, name, color_hex, extra_price, description')
      .eq('active', true)
      .order('sort_order', { ascending: true });
    if (error) throw error;
    return data || [];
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

async function loadProducts() {
  try {
    const [paints, firstTry] = await Promise.all([
      loadPaints(),
      queryProducts(`${PRODUCT_FIELDS}, is_new, is_popular`)
    ]);

    // Si aún no existen las columnas is_new / is_popular en la BD, carga sin ellas
    let result = firstTry;
    if (result.error && /is_new|is_popular/.test(result.error.message || '')) {
      result = await queryProducts(PRODUCT_FIELDS);
    }

    if (result.error) throw result.error;
    allProducts = (result.data || []).map(p => ({ ...p, paintOptions: paintOptionsFor(p, paints) }));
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
    // Si hay pinturas para elegir, se abre el detalle para escoger el acabado
    if (product.paintOptions?.length) {
      openProductModal(product);
    } else if (window.Cart?.addItem) {
      window.Cart.addItem(product, null);
    }
  });

  const card = h('div', { className: 'card catalog-card scroll-reveal' },
    img(imageUrl, product.name, 'catalog-image'),
    h('div', { className: 'catalog-info' },
      h('div', { className: 'catalog-name' }, product.name),
      h('div', { className: 'catalog-price' }, `${t('catalog.from')} $${formatMoney(product.price)}`),
      h('div', { className: 'catalog-meta' }, categoryName),
      h('span', { className: 'catalog-status' }, status)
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
