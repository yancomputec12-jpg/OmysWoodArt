// Modal de detalle de producto: info, pintura, calculadora de envío y formulario de cotización.
// El esqueleto es HTML estático; todos los datos se insertan con textContent / value.
import supabase, { invokeFunction, formatMoney } from './supabase-client.js';
import { fillSelect } from './dom.js';
import { renderPaintPicker } from './paint-picker.js';

const WHATSAPP_NUMBER = '17875550123';
const ERROR_BG = '#fee2e2';
const ERROR_COLOR = '#991b1b';

let municipalities = [];
let currentProduct = null;
let currentPaint = null;
let bound = false;

// Precio del producto + extra de la pintura elegida
const currentPrice = () =>
  (Number(currentProduct?.price) || 0) + (Number(currentPaint?.extra_price) || 0);
const paintText = () => (currentPaint ? ` (Pintura: ${currentPaint.name})` : '');

export function setMunicipalities(list) {
  municipalities = list || [];
}

const SKELETON = `
  <img alt="" class="product-modal-image">
  <div class="catalog-info">
    <div class="product-modal-title"></div>
    <div class="catalog-meta" data-field="category"></div>
  </div>
  <p class="product-modal-description"></p>
  <p class="catalog-meta product-modal-measures" data-field="measures" hidden></p>
  <div class="product-modal-price"></div>
  <div class="paint-picker" data-field="paints" hidden></div>
  <div class="product-modal-actions">
    <button type="button" class="btn btn-add-cart">Añadir al pedido</button>
    <a target="_blank" rel="noopener noreferrer" class="btn" data-field="wa-link" style="background-color: var(--accent);">Consultar por WhatsApp</a>
  </div>
  <div class="product-modal-divider"></div>
  <h3 class="product-modal-section-title">Calcular Envío</h3>
  <div class="delivery-calculator">
    <div>
      <label for="modal-municipality">Municipio de entrega</label>
      <select id="modal-municipality" class="delivery-calculator-select"></select>
    </div>
    <button type="button" id="modal-calc-btn" class="btn" style="width: 100%;">Calcular Envío</button>
    <div id="modal-calc-result" class="delivery-calculator-result" style="display: none;"></div>
  </div>
  <div class="product-modal-divider"></div>
  <h3 class="product-modal-section-title">Solicitar Cotización</h3>
  <form id="modal-quote-form" class="quote-form" novalidate>
    <div class="quote-form-row">
      <div><label for="modal-lead-name">Nombre *</label>
        <input type="text" id="modal-lead-name" class="quote-form-input" required></div>
      <div><label for="modal-lead-email">Email</label>
        <input type="email" id="modal-lead-email" class="quote-form-input"></div>
    </div>
    <div class="quote-form-row">
      <div><label for="modal-lead-phone">Teléfono *</label>
        <input type="tel" id="modal-lead-phone" class="quote-form-input" required></div>
      <div><label for="modal-lead-municipality">Municipio</label>
        <select id="modal-lead-municipality" class="quote-form-select"></select></div>
    </div>
    <div><label for="modal-lead-message">Mensaje</label>
      <textarea id="modal-lead-message" class="quote-form-textarea" rows="3" placeholder="Detalles de tu proyecto..."></textarea></div>
    <div class="quote-form-actions">
      <button type="submit" class="btn">Enviar Cotización</button>
      <button type="button" id="modal-whatsapp-btn" class="btn" style="background-color: var(--accent);">Enviar por WhatsApp</button>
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

  body.innerHTML = SKELETON; // estático, sin datos de usuario
  const image = $('.product-modal-image');
  image.src = product.images?.[0] || 'assets/hero-banner.jpg';
  image.alt = product.name || '';
  image.addEventListener('error', () => { image.src = 'assets/hero-banner.jpg'; }, { once: true });

  $('.product-modal-title').textContent = product.name || '';
  $('[data-field="category"]').textContent = product.categories?.name || '';
  $('.product-modal-description').textContent = product.description || 'Sin descripción disponible.';

  // Medidas y peso: los pone el administrador en Admin → Productos (solo lectura aquí)
  const measuresEl = $('[data-field="measures"]');
  const measuresText = formatMeasures(product);
  measuresEl.hidden = !measuresText;
  measuresEl.textContent = measuresText;

  currentPaint = null;
  $('#modal-calc-result').style.display = 'none';
  const updatePrice = () => {
    const total = formatMoney(currentPrice());
    $('.product-modal-price').textContent = `Desde $${total}`;
    $('#modal-calc-result').style.display = 'none'; // el envío depende de la pintura: recalcular
    $('[data-field="wa-link"]').href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
      `Hola, me interesa el producto: ${product.name}${paintText()}`)}`;
  };
  renderPaintPicker($('[data-field="paints"]'), product.paintOptions || [], (paint) => {
    currentPaint = paint;
    updatePrice();
  });
  updatePrice();

  const munLabel = (m) => `${m.name} (${m.region})`;
  fillSelect($('#modal-municipality'), municipalities, { placeholder: 'Selecciona un municipio', label: munLabel });
  fillSelect($('#modal-lead-municipality'), municipalities, { placeholder: 'Selecciona un municipio', label: munLabel });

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
      window.Cart.addItem(currentProduct, currentPaint);
    }
    if (e.target.closest('#modal-calc-btn')) calculateShipping();
    if (e.target.closest('#modal-whatsapp-btn')) sendWhatsApp();
  });
  modal.addEventListener('submit', (e) => {
    if (e.target.id === 'modal-quote-form') submitQuote(e);
  });
}

// "Medidas: 180 × 90 × 75 cm (largo × ancho × alto) · Peso: 25 kg"
function formatMeasures(product) {
  const n = (v) => (Number(v) > 0 ? String(Number(v)) : '');
  const [l, w, hgt, kg] = [n(product.length_cm), n(product.width_cm), n(product.height_cm), n(product.weight_kg)];
  const parts = [];
  if (l && w && hgt) parts.push(`Medidas: ${l} × ${w} × ${hgt} cm (largo × ancho × alto)`);
  if (kg) parts.push(`Peso: ${kg} kg`);
  return parts.join(' · ');
}

// El envío se calcula en el servidor con las medidas, el peso y el precio
// que el administrador guardó para este producto (y la pintura elegida).
async function calculateShipping() {
  const calcBtn = $('#modal-calc-btn');
  const municipalityId = $('#modal-municipality').value;

  if (!municipalityId) {
    showCalcResult('Por favor selecciona un municipio', true);
    return;
  }

  calcBtn.disabled = true;
  calcBtn.textContent = 'Calculando...';
  try {
    const { ok, data } = await invokeFunction('calculate-shipping', {
      municipalityId,
      items: [{ product_id: currentProduct.id, paint_id: currentPaint?.id ?? null, qty: 1 }]
    });

    if (!ok) {
      showCalcResult(`Error: ${data.error || 'No se pudo calcular el envío'}`, true);
      return;
    }
    const shipping = Number(data.deliveryPrice) || 0;
    const amount = Number(data.orderAmount) || currentPrice();
    const el = $('#modal-calc-result');
    showCalcResult('', false);
    const strong = document.createElement('strong');
    strong.textContent = `Envío a ${data.municipality}: $${formatMoney(shipping)}`;
    const small = document.createElement('small');
    small.textContent = `Producto: $${formatMoney(amount)} | Total: $${formatMoney(amount + shipping)}`;
    el.append(strong, document.createElement('br'), small);
    if (data.freeDelivery) {
      const free = document.createElement('small');
      free.style.color = 'var(--accent)';
      free.textContent = '¡Envío gratis!';
      el.append(document.createElement('br'), free);
    }
  } catch (error) {
    console.error('Error calculating shipping:', error);
    showCalcResult('Error al calcular el envío', true);
  } finally {
    calcBtn.disabled = false;
    calcBtn.textContent = 'Calcular Envío';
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
    showQuoteMessage('Nombre y teléfono son obligatorios', 'error');
    return;
  }

  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Enviando...';

  try {
    const productLine = `Producto: ${currentProduct?.name || ''}${paintText()}`;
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

    showQuoteMessage('Cotización enviada correctamente. Te contactaremos pronto.', 'success');
    form.reset();
  } catch (error) {
    console.error('Error saving lead:', error);
    showQuoteMessage('Error al enviar la cotización. Intenta de nuevo.', 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Enviar Cotización';
  }
}

function sendWhatsApp() {
  const lead = readLeadForm();
  if (!lead.name || !lead.phone) {
    showQuoteMessage('Por favor completa nombre y teléfono para usar WhatsApp', 'error');
    return;
  }

  const municipalityText = lead.municipalityId
    ? municipalities.find(m => String(m.id) === lead.municipalityId)?.name || lead.municipalityId
    : 'No especificado';

  const text = `Hola, mi nombre es ${lead.name}. Me interesa cotizar: ${currentProduct?.name || ''}${paintText()}. Municipio: ${municipalityText}. ${lead.message ? 'Mensaje: ' + lead.message : ''}`;
  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}
