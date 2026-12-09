// Modal de detalle de producto: info, pintura, calculadora de envío y formulario de cotización.
// El esqueleto es HTML estático con textos del diccionario (i18n-dict.js);
// los datos del producto se insertan con textContent / value.
// Los mensajes que recibe el negocio (WhatsApp / cotización) van siempre en español.
import supabase, { invokeFunction, formatMoney } from './supabase-client.js';
import { fillSelect } from './dom.js';
import { renderPaintPicker } from './paint-picker.js';
import { renderSizePicker, sizeOptionsFor, sizePhoto } from './size-picker.js';
import { t } from './i18n.js';
import { formatFtIn, kgToLb } from './units.js';

const WHATSAPP_NUMBER = '19395992658'; // 939-599-2658
const ERROR_BG = '#fee2e2';
const ERROR_COLOR = '#991b1b';

let municipalities = [];
let currentProduct = null;
let currentPaint = null;
let currentSize = null;
let bound = false;

// Precio del tamaño elegido (o del producto) + extra de la pintura elegida
const currentPrice = () =>
  (Number(currentSize ? currentSize.price : currentProduct?.price) || 0) + (Number(currentPaint?.extra_price) || 0);
// Para el negocio (en español). El admin lee "(Tamaño: ...)" y "(Pintura: ...)" en las cotizaciones.
const sizeText = () => (currentSize ? ` (Tamaño: ${currentSize.label})` : '');
const paintText = () => (currentPaint ? ` (Pintura: ${currentPaint.name})` : '');
const choiceText = () => `${sizeText()}${paintText()}`;

export function setMunicipalities(list) {
  municipalities = list || [];
}

// Textos del diccionario (estáticos, sin datos de usuario)
const skeleton = () => `
  <img alt="" class="product-modal-image">
  <div class="catalog-info">
    <div class="product-modal-title"></div>
    <div class="catalog-meta" data-field="category"></div>
  </div>
  <p class="product-modal-description"></p>
  <p class="catalog-meta product-modal-measures" data-field="measures" hidden></p>
  <div class="product-modal-price"></div>
  <div class="size-picker" data-field="sizes" hidden></div>
  <div class="paint-picker" data-field="paints" hidden></div>
  <div class="product-modal-actions">
    <button type="button" class="btn btn-add-cart">${t('catalog.add')}</button>
    <a target="_blank" rel="noopener noreferrer" class="btn" data-field="wa-link" style="background-color: var(--accent);">${t('modal.consultWhatsapp')}</a>
  </div>
  <div class="product-modal-divider"></div>
  <h3 class="product-modal-section-title">${t('shipping.title')}</h3>
  <div class="delivery-calculator">
    <div>
      <label for="modal-municipality">${t('shipping.municipality')}</label>
      <select id="modal-municipality" class="delivery-calculator-select"></select>
    </div>
    <button type="button" id="modal-calc-btn" class="btn" style="width: 100%;">${t('shipping.button')}</button>
    <div id="modal-calc-result" class="delivery-calculator-result" style="display: none;"></div>
  </div>
  <div class="product-modal-divider"></div>
  <h3 class="product-modal-section-title">${t('quote.title')}</h3>
  <form id="modal-quote-form" class="quote-form" novalidate>
    <div class="quote-form-row">
      <div><label for="modal-lead-name">${t('quote.name')}</label>
        <input type="text" id="modal-lead-name" class="quote-form-input" required></div>
      <div><label for="modal-lead-email">${t('quote.email')}</label>
        <input type="email" id="modal-lead-email" class="quote-form-input"></div>
    </div>
    <div class="quote-form-row">
      <div><label for="modal-lead-phone">${t('quote.phone')}</label>
        <input type="tel" id="modal-lead-phone" class="quote-form-input" required></div>
      <div><label for="modal-lead-municipality">${t('quote.municipality')}</label>
        <select id="modal-lead-municipality" class="quote-form-select"></select></div>
    </div>
    <div><label for="modal-lead-message">${t('quote.message')}</label>
      <textarea id="modal-lead-message" class="quote-form-textarea" rows="3" placeholder="${t('quote.messagePlaceholder')}"></textarea></div>
    <div class="quote-form-actions">
      <button type="submit" class="btn">${t('quote.send')}</button>
      <button type="button" id="modal-whatsapp-btn" class="btn" style="background-color: var(--accent);">${t('quote.whatsapp')}</button>
    </div>
    <div id="modal-quote-message" class="quote-form-message"></div>
  </form>`;

const $ = (sel) => document.querySelector(`#product-modal ${sel}`);

function showCalcResult(text, isError) {
  const el = $('#modal-calc-result');
  el.textContent = text;
  el.style.display = 'block';
  el.style.backgroundColor = isError ? ERROR_BG : 'var(--accent-soft)';
  el.style.color = isError ? ERROR_COLOR : 'var(--accent)';
}

function showQuoteMessage(text, type) {
  const el = $('#modal-quote-message');
  el.textContent = text;
  el.className = `quote-form-message ${type}`;
}

// Solo IDs numéricos reales de la BD
const dbId = (id) => (/^\d+$/.test(String(id ?? '')) ? Number(id) : null);

export function openProductModal(product) {
  const modal = document.getElementById('product-modal');
  if (!modal) return;
  const body = modal.querySelector('.product-modal-body');
  currentProduct = product;
  bindOnce(modal);

  body.innerHTML = skeleton(); // estático, sin datos de usuario
  const image = $('.product-modal-image');
  image.src = product.images?.[0] || 'assets/hero-banner.jpg';
  image.alt = product.name || '';
  image.addEventListener('error', () => { image.src = 'assets/hero-banner.jpg'; }, { once: true });

  $('.product-modal-title').textContent = product.name || '';
  $('[data-field="category"]').textContent = product.categories?.name || '';
  $('.product-modal-description').textContent = product.description || t('modal.noDescription');

  currentPaint = null;
  currentSize = null;
  $('#modal-calc-result').style.display = 'none';

  // Precio, medidas y enlace de WhatsApp según el tamaño y la pintura elegidos
  const update = () => {
    const total = formatMoney(currentPrice());
    // Con tamaño elegido el precio es exacto; sin tamaños sigue siendo "Desde"
    $('.product-modal-price').textContent = currentSize ? `$${total}` : `${t('catalog.from')} $${total}`;
    $('#modal-calc-result').style.display = 'none'; // el envío depende de la elección: recalcular

    // Medidas y peso: las pone el administrador (del tamaño elegido, o del producto)
    const measuresEl = $('[data-field="measures"]');
    const measuresText = formatMeasures(currentSize ? { ...product, ...withoutEmpty(currentSize) } : product);
    measuresEl.hidden = !measuresText;
    measuresEl.textContent = measuresText;

    $('[data-field="wa-link"]').href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
      `Hola, me interesa el producto: ${product.name}${choiceText()}`)}`;
  };

  renderSizePicker($('[data-field="sizes"]'), product.sizeOptions || sizeOptionsFor(product), (size) => {
    currentSize = size;
    // La foto grande cambia a la de la medida elegida (si tiene)
    const photo = sizePhoto(size, product);
    if (image.getAttribute('src') !== photo) image.src = photo;
    update();
  }, product);
  renderPaintPicker($('[data-field="paints"]'), product.paintOptions || [], (paint) => {
    currentPaint = paint;
    update();
  });
  update();

  const munLabel = (m) => `${m.name} (${m.region})`;
  const placeholder = t('shipping.selectMunicipality');
  fillSelect($('#modal-municipality'), municipalities, { placeholder, label: munLabel });
  fillSelect($('#modal-lead-municipality'), municipalities, { placeholder, label: munLabel });

  modal.showModal();
}

// Los eventos se delegan en el <dialog> una sola vez
function bindOnce(modal) {
  if (bound) return;
  bound = true;

  modal.querySelector('.product-modal-close').addEventListener('click', () => modal.close());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
    if (e.target.closest('.btn-add-cart') && currentProduct && window.Cart?.addItem) {
      window.Cart.addItem(currentProduct, currentPaint, currentSize);
    }
    if (e.target.closest('#modal-calc-btn')) calculateShipping();
    if (e.target.closest('#modal-whatsapp-btn')) sendWhatsApp();
  });
  modal.addEventListener('submit', (e) => {
    if (e.target.id === 'modal-quote-form') submitQuote(e);
  });

  // Si cambian el idioma con el detalle abierto, se vuelve a dibujar
  document.addEventListener('langchange', () => {
    if (modal.open && currentProduct) {
      modal.close();
      openProductModal(currentProduct);
    }
  });
}

// Quita los campos vacíos de un tamaño (para usar las medidas del producto en su lugar)
function withoutEmpty(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined && v !== ''));
}

// "Medidas: 6' × 3' × 2' 6" (largo × ancho × alto) · Peso: 55 lb"
// (en la base de datos se guardan en cm y kg; aquí se muestran en pies, pulgadas y libras)
function formatMeasures(product) {
  const [l, w, hgt] = [formatFtIn(product.length_cm), formatFtIn(product.width_cm), formatFtIn(product.height_cm)];
  const lb = kgToLb(product.weight_kg);
  const parts = [];
  if (l && w && hgt) parts.push(`${t('modal.measures')}: ${l} × ${w} × ${hgt} (${t('modal.measuresOrder')})`);
  if (lb) parts.push(`${t('modal.weight')}: ${lb} lb`);
  return parts.join(' · ');
}

// El envío se calcula en el servidor con las medidas, el peso y el precio
// que el administrador guardó para este producto (y la pintura elegida).
async function calculateShipping() {
  const calcBtn = $('#modal-calc-btn');
  const municipalityId = $('#modal-municipality').value;

  if (!municipalityId) {
    showCalcResult(t('shipping.pleaseSelect'), true);
    return;
  }

  calcBtn.disabled = true;
  calcBtn.textContent = t('shipping.calculating');
  try {
    const { ok, data } = await invokeFunction('calculate-shipping', {
      municipalityId,
      items: [{ product_id: currentProduct.id, size_id: currentSize?.id ?? null, paint_id: currentPaint?.id ?? null, qty: 1 }]
    });

    if (!ok) {
      showCalcResult(`${t('common.error')}: ${data.error || t('shipping.error')}`, true);
      return;
    }
    const shipping = Number(data.deliveryPrice) || 0;
    const amount = Number(data.orderAmount) || currentPrice();
    const el = $('#modal-calc-result');
    showCalcResult('', false);
    const strong = document.createElement('strong');
    strong.textContent = `${t('shipping.to')} ${data.municipality}: $${formatMoney(shipping)}`;
    const small = document.createElement('small');
    small.textContent = `${t('shipping.product')}: $${formatMoney(amount)} | ${t('shipping.total')}: $${formatMoney(amount + shipping)}`;
    el.append(strong, document.createElement('br'), small);
    if (data.freeDelivery) {
      const free = document.createElement('small');
      free.style.color = 'var(--accent)';
      free.textContent = t('shipping.free');
      el.append(document.createElement('br'), free);
    }
  } catch (error) {
    console.error('Error calculating shipping:', error);
    showCalcResult(t('shipping.error'), true);
  } finally {
    calcBtn.disabled = false;
    calcBtn.textContent = t('shipping.button');
  }
}

function readLeadForm() {
  return {
    name: $('#modal-lead-name').value.trim(),
    email: $('#modal-lead-email').value.trim(),
    phone: $('#modal-lead-phone').value.trim(),
    municipalityId: $('#modal-lead-municipality').value,
    message: $('#modal-lead-message').value.trim()
  };
}

async function submitQuote(e) {
  e.preventDefault();
  const form = e.target;
  const lead = readLeadForm();

  if (!lead.name || !lead.phone) {
    showQuoteMessage(t('quote.required'), 'error');
    return;
  }

  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = t('quote.sending');

  try {
    const productLine = `Producto: ${currentProduct?.name || ''}${choiceText()}`;
    const { error } = await supabase.from('leads').insert([{
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      municipality_id: dbId(lead.municipalityId),
      product_id: dbId(currentProduct?.id),
      message: lead.message ? `${productLine}\n${lead.message}` : productLine,
      status: 'nuevo'
    }]);
    if (error) throw error;

    showQuoteMessage(t('quote.ok'), 'success');
    form.reset();
  } catch (error) {
    console.error('Error saving lead:', error);
    showQuoteMessage(t('quote.fail'), 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = t('quote.send');
  }
}

function sendWhatsApp() {
  const lead = readLeadForm();
  if (!lead.name || !lead.phone) {
    showQuoteMessage(t('quote.whatsappRequired'), 'error');
    return;
  }

  const municipalityText = lead.municipalityId
    ? municipalities.find(m => String(m.id) === lead.municipalityId)?.name || lead.municipalityId
    : 'No especificado';

  const text = `Hola, mi nombre es ${lead.name}. Me interesa cotizar: ${currentProduct?.name || ''}${choiceText()}. Municipio: ${municipalityText}. ${lead.message ? 'Mensaje: ' + lead.message : ''}`;
  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}
