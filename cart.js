import supabase, { invokeFunction, formatMoney } from './supabase-client.js';
import { h, fillSelect, img } from './dom.js';
import { t } from './i18n.js';

const STORAGE_KEY = 'omys_cart';
const PHONE_REGEX = /^(?:\+?1[-.\s]?)?(?:\(?787\)?|\(?939\)?)[-.\s]?\d{3}[-.\s]?\d{4}$/;

const Cart = {
  items: [],
  dialog: null,
  orderDialog: null,
  municipalityId: null,
  municipalitiesLoaded: false,
  shipping: { cost: 0, ok: false },
  summaryRequest: 0,

  init() {
    this.loadFromStorage();
    this.createDialogs();
    this.bindEvents();
    this.render();

    // Al cambiar de idioma: los títulos con data-i18n se traducen solos;
    // aquí se redibujan los productos, el resumen y la opción "Selecciona un municipio"
    document.addEventListener('langchange', () => {
      const firstOption = this.dialog.querySelector('#cart-municipality option[value=""]');
      if (firstOption) firstOption.textContent = t('cart.selectMunicipality');
      this.render();
    });
  },

  loadFromStorage() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      this.items = Array.isArray(stored)
        // Solo productos reales de la BD (IDs numéricos); descarta los de prueba antiguos
        ? stored.filter(i => i && /^\d+$/.test(String(i.id)) && Number.isFinite(Number(i.price)))
          .map(i => ({
            ...i,
            key: i.key || this.itemKey(i.id, i.paintId, i.sizeId),
            qty: Math.min(99, Math.max(1, parseInt(i.qty) || 1))
          }))
        : [];
    } catch (e) {
      this.items = [];
    }
  },

  saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    } catch (e) {
      // almacenamiento no disponible (modo privado): el carrito sigue en memoria
    }
  },

  createDialogs() {
    // Esqueletos estáticos (sin datos de usuario). data-i18n = se traducen al cambiar de idioma
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'cart-dialog';
    this.dialog.innerHTML = `
      <div class="cart-header">
        <h2 class="cart-title" data-i18n="cart.title">${t('cart.title')}</h2>
        <button class="cart-close" aria-label="${t('cart.close')}" data-i18n-aria="cart.close">&times;</button>
      </div>
      <div class="cart-body" id="cart-body"></div>
      <div class="cart-footer">
        <div class="cart-municipality">
          <label for="cart-municipality" data-i18n="cart.municipality">${t('cart.municipality')}</label>
          <select id="cart-municipality"><option value="" data-i18n="cart.selectMunicipality">${t('cart.selectMunicipality')}</option></select>
        </div>
        <div class="cart-summary" id="cart-summary"></div>
        <button class="btn cart-checkout-btn" id="cart-checkout-btn" disabled data-i18n="cart.checkout">${t('cart.checkout')}</button>
      </div>
    `;
    document.body.appendChild(this.dialog);

    this.orderDialog = document.createElement('dialog');
    this.orderDialog.className = 'order-form-dialog';
    this.orderDialog.innerHTML = `
      <div class="order-form-header">
        <h2 class="order-form-title" data-i18n="order.title">${t('order.title')}</h2>
      </div>
      <div class="order-form-body">
        <form id="order-form" novalidate>
          <div class="order-form-group">
            <label class="order-form-label" for="order-name" data-i18n="order.name">${t('order.name')}</label>
            <input type="text" id="order-name" class="order-form-input" required>
          </div>
          <div class="order-form-group">
            <label class="order-form-label" for="order-phone" data-i18n="order.phone">${t('order.phone')}</label>
            <input type="tel" id="order-phone" class="order-form-input" placeholder="787-555-0123" required>
          </div>
          <div class="order-form-group">
            <label class="order-form-label" for="order-notes" data-i18n="order.notes">${t('order.notes')}</label>
            <textarea id="order-notes" class="order-form-textarea" placeholder="${t('order.notesPlaceholder')}" data-i18n-placeholder="order.notesPlaceholder"></textarea>
          </div>
          <!-- Campo trampa anti-spam -->
          <div class="order-form-honeypot" aria-hidden="true">
            <label for="order-website">Sitio web</label>
            <input type="text" id="order-website" name="website" tabindex="-1" autocomplete="off">
          </div>
          <button type="submit" class="btn order-form-submit" id="order-submit-btn" data-i18n="order.submit">${t('order.submit')}</button>
          <div id="order-message" class="order-form-message"></div>
        </form>
      </div>
    `;
    document.body.appendChild(this.orderDialog);
  },

  bindEvents() {
    this.dialog.querySelector('.cart-close').addEventListener('click', () => this.close());
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.close();
    });

    const munSelect = this.dialog.querySelector('#cart-municipality');
    munSelect.addEventListener('change', () => {
      this.municipalityId = munSelect.value || null;
      this.renderSummary();
    });

    this.dialog.querySelector('#cart-checkout-btn').addEventListener('click', () => this.openOrderForm());

    // Delegación para los controles de cada producto
    this.dialog.querySelector('#cart-body').addEventListener('click', (e) => {
      const itemEl = e.target.closest('.cart-item');
      if (!itemEl) return;
      const key = itemEl.dataset.key;
      const item = this.findItem(key);
      if (!item) return;

      const qtyBtn = e.target.closest('.cart-qty-btn');
      if (qtyBtn) {
        this.updateQty(key, qtyBtn.dataset.action === 'increase' ? item.qty + 1 : item.qty - 1);
      } else if (e.target.closest('.cart-item-remove')) {
        this.removeItem(key);
      }
    });

    this.orderDialog.querySelector('#order-form').addEventListener('submit', (e) => this.handleOrderSubmit(e));
    this.orderDialog.addEventListener('click', (e) => {
      if (e.target === this.orderDialog) this.closeOrderForm();
    });
  },

  // Cada combinación producto + pintura es una línea distinta del carrito
  itemKey(productId, paintId, sizeId) {
    return `${productId}:${paintId ?? ''}:${sizeId ?? ''}`;
  },

  findItem(key) {
    return this.items.find(i => i.key === String(key));
  },

  // paint = fila de la tabla "paints" (o null si el producto no tiene pinturas)
  // size = fila de la tabla "product_sizes" (o null si el producto no tiene tamaños)
  addItem(product, paint = null, size = null) {
    const key = this.itemKey(product.id, paint?.id, size?.id);
    const existing = this.findItem(key);
    if (existing) {
      existing.qty = Math.min(99, existing.qty + 1);
    } else {
      this.items.push({
        key,
        id: product.id,
        name: product.name,
        paintId: paint ? paint.id : null,
        paintName: paint ? paint.name : '',
        sizeId: size ? size.id : null,
        sizeName: size ? size.label : '',
        // Precio de referencia; el precio final lo calcula el servidor
        price: (Number(size ? size.price : product.price) || 0) + (Number(paint?.extra_price) || 0),
        image: (size?.image_url && /^https:\/\//i.test(size.image_url) ? size.image_url : product.images?.[0]) || 'assets/hero-banner.jpg',
        qty: 1
      });
    }
    this.saveToStorage();
    this.open();
  },

  removeItem(key) {
    this.items = this.items.filter(item => item.key !== String(key));
    this.saveToStorage();
    this.render();
  },

  updateQty(key, qty) {
    const item = this.findItem(key);
    if (item) {
      item.qty = Math.min(99, Math.max(1, qty));
      this.saveToStorage();
      this.render();
    }
  },

  orderItems() {
    return this.items.map(item => ({ product_id: item.id, size_id: item.sizeId ?? null, paint_id: item.paintId ?? null, qty: item.qty }));
  },

  getSubtotal() {
    return this.items.reduce((sum, item) => sum + Number(item.price) * item.qty, 0);
  },

  // El servidor calcula con los precios y medidas reales de cada producto
  async calculateShipping() {
    if (!this.municipalityId || this.items.length === 0) return { cost: 0, ok: false };
    try {
      const { ok, data } = await invokeFunction('calculate-shipping', {
        municipalityId: this.municipalityId,
        items: this.orderItems()
      });
      if (!ok) {
        console.warn('Shipping error:', data.error);
        return { cost: 0, ok: false, error: data.error };
      }
      return { cost: Number(data.deliveryPrice) || 0, ok: true };
    } catch (e) {
      console.error('Error calculating shipping:', e);
      return { cost: 0, ok: false };
    }
  },

  summaryRow(label, value, extraClass = '') {
    return h('div', { className: `cart-summary-row ${extraClass}`.trim() },
      h('span', {}, label), h('span', {}, value));
  },

  async renderSummary() {
    const summaryEl = this.dialog.querySelector('#cart-summary');
    const checkoutBtn = this.dialog.querySelector('#cart-checkout-btn');
    const request = ++this.summaryRequest;
    const subtotal = this.getSubtotal();

    checkoutBtn.disabled = true;
    let shippingText = t('cart.selectMunicipalityShort');
    this.shipping = { cost: 0, ok: false };

    if (this.municipalityId && this.items.length) {
      summaryEl.replaceChildren(
        this.summaryRow(t('cart.subtotal'), `$${formatMoney(subtotal)}`),
        this.summaryRow(t('cart.shipping'), t('cart.calculating'))
      );
      this.shipping = await this.calculateShipping();
      if (request !== this.summaryRequest) return; // llegó una respuesta más nueva
      shippingText = this.shipping.ok ? `$${formatMoney(this.shipping.cost)}` : t('cart.unavailable');
    }

    summaryEl.replaceChildren(
      this.summaryRow(t('cart.subtotal'), `$${formatMoney(subtotal)}`),
      this.summaryRow(t('cart.shipping'), shippingText),
      this.summaryRow(t('cart.total'), `$${formatMoney(subtotal + this.shipping.cost)}`, 'total')
    );

    checkoutBtn.disabled = this.items.length === 0 || !this.municipalityId || !this.shipping.ok;
  },

  renderItem(item) {
    return h('div', { className: 'cart-item', dataset: { key: item.key } },
      img(item.image, item.name, 'cart-item-image'),
      h('div', { className: 'cart-item-info' },
        h('span', { className: 'cart-item-name' }, item.name),
        item.sizeName && h('span', { className: 'cart-item-price', style: { color: 'var(--ink-soft)' } }, `${t('cart.size')}: ${item.sizeName}`),
        item.paintName && h('span', { className: 'cart-item-price', style: { color: 'var(--ink-soft)' } }, `${t('cart.paint')}: ${item.paintName}`),
        h('span', { className: 'cart-item-price' }, `$${formatMoney(item.price)} ${t('cart.each')}`)
      ),
      h('div', { className: 'cart-item-qty' },
        h('button', { className: 'cart-qty-btn', type: 'button', dataset: { action: 'decrease' }, 'aria-label': t('cart.decrease') }, '−'),
        h('input', { type: 'number', className: 'cart-qty-input', value: String(item.qty), min: '1', max: '99', readOnly: true }),
        h('button', { className: 'cart-qty-btn', type: 'button', dataset: { action: 'increase' }, 'aria-label': t('cart.increase') }, '+')
      ),
      h('div', { className: 'cart-item-total' }, `$${formatMoney(Number(item.price) * item.qty)}`),
      h('button', { className: 'cart-item-remove', type: 'button', 'aria-label': t('cart.remove') }, '✕')
    );
  },

  render() {
    const bodyEl = this.dialog.querySelector('#cart-body');

    if (this.items.length === 0) {
      bodyEl.replaceChildren(h('div', { className: 'cart-empty' }, t('cart.empty')));
    } else {
      bodyEl.replaceChildren(
        h('div', { className: 'cart-items', id: 'cart-items' }, this.items.map(item => this.renderItem(item)))
      );
    }

    this.loadMunicipalities();
    this.renderSummary();
  },

  async loadMunicipalities() {
    if (this.municipalitiesLoaded) return;
    try {
      const { data, error } = await supabase
        .from('municipalities')
        .select('id, name')
        .eq('active', true)
        .order('name');
      if (error) throw error;

      const select = this.dialog.querySelector('#cart-municipality');
      fillSelect(select, data || [], { placeholder: t('cart.selectMunicipality') });
      if (this.municipalityId) select.value = this.municipalityId;
      this.municipalitiesLoaded = true;
    } catch (e) {
      console.error('Error loading municipalities:', e);
    }
  },

  open() {
    this.render();
    if (!this.dialog.open) this.dialog.showModal();
  },

  close() {
    this.dialog.close();
  },

  openOrderForm() {
    this.close();
    this.orderDialog.showModal();
  },

  closeOrderForm() {
    this.orderDialog.close();
  },

  setMessage(el, text, type = '') {
    el.textContent = text;
    el.className = `order-form-message ${type}`.trim();
  },

  async handleOrderSubmit(e) {
    e.preventDefault();

    const form = e.target;
    const name = form.querySelector('#order-name').value.trim();
    const phone = form.querySelector('#order-phone').value.trim();
    const notes = form.querySelector('#order-notes').value.trim();
    const website = form.querySelector('#order-website').value.trim();
    const submitBtn = form.querySelector('#order-submit-btn');
    const messageEl = form.querySelector('#order-message');

    // Trampa anti-spam: simula éxito sin enviar nada
    if (website) {
      this.setMessage(messageEl, t('order.thanks'), 'success');
      setTimeout(() => this.closeOrderForm(), 2000);
      return;
    }

    if (!name) return this.setMessage(messageEl, t('order.errName'), 'error');
    if (!PHONE_REGEX.test(phone)) {
      return this.setMessage(messageEl, t('order.errPhone'), 'error');
    }
    if (!this.municipalityId) return this.setMessage(messageEl, t('order.errMunicipality'), 'error');
    if (this.items.length === 0) return this.setMessage(messageEl, t('order.errEmpty'), 'error');

    submitBtn.disabled = true;
    submitBtn.textContent = t('order.processing');

    try {
      // Precios, envío y total los calcula el servidor
      const { ok, data } = await invokeFunction('create-order', {
        customer_name: name,
        customer_phone: phone,
        notes,
        municipality_id: this.municipalityId,
        items: this.orderItems()
      });
      if (!ok) throw new Error(data.error || t('order.errCreate'));

      this.setMessage(messageEl, t('order.thanks'), 'success');
      this.items = [];
      this.saveToStorage();
      this.render();

      setTimeout(() => {
        this.closeOrderForm();
        form.reset();
        this.setMessage(messageEl, '');
        submitBtn.disabled = false;
        submitBtn.textContent = t('order.submit');
      }, 3000);
    } catch (error) {
      this.setMessage(messageEl, `Error: ${error.message}`, 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = t('order.submit');
    }
  }
};

// Exponer de inmediato para catalog.js / product-modal.js
window.Cart = Cart;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => Cart.init());
} else {
  Cart.init();
}
