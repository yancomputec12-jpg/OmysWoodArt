import supabase, { invokeFunction, formatMoney } from './supabase-client.js';
import { h, fillSelect, img } from './dom.js';

const STORAGE_KEY = 'omys_cart';
const PHONE_REGEX = /^(?:\+?1[-.\s]?)?(?:\(?787\)?|\(?939\)?)[-.\s]?\d{3}[-.\s]?\d{4}$/;
const THANKS = '¡Gracias! Le estaremos llamando próximamente para confirmar su pedido.';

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
  },

  loadFromStorage() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      this.items = Array.isArray(stored)
        // Solo productos reales de la BD (IDs numéricos); descarta los de prueba antiguos
        ? stored.filter(i => i && /^\d+$/.test(String(i.id)) && Number.isFinite(Number(i.price)))
          .map(i => ({
            ...i,
            key: i.key || this.itemKey(i.id, i.paintId),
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
    // Esqueletos estáticos (sin datos de usuario)
    this.dialog = document.createElement('dialog');
    this.dialog.className = 'cart-dialog';
    this.dialog.innerHTML = `
      <div class="cart-header">
        <h2 class="cart-title">Tu Pedido</h2>
        <button class="cart-close" aria-label="Cerrar carrito">&times;</button>
      </div>
      <div class="cart-body" id="cart-body"></div>
      <div class="cart-footer">
        <div class="cart-municipality">
          <label for="cart-municipality">Municipio para envío</label>
          <select id="cart-municipality"><option value="">Selecciona un municipio</option></select>
        </div>
        <div class="cart-summary" id="cart-summary"></div>
        <button class="btn cart-checkout-btn" id="cart-checkout-btn" disabled>Ordenar</button>
      </div>
    `;
    document.body.appendChild(this.dialog);

    this.orderDialog = document.createElement('dialog');
    this.orderDialog.className = 'order-form-dialog';
    this.orderDialog.innerHTML = `
      <div class="order-form-header">
        <h2 class="order-form-title">Confirmar Pedido</h2>
      </div>
      <div class="order-form-body">
        <form id="order-form" novalidate>
          <div class="order-form-group">
            <label class="order-form-label" for="order-name">Nombre *</label>
            <input type="text" id="order-name" class="order-form-input" required>
          </div>
          <div class="order-form-group">
            <label class="order-form-label" for="order-phone">Teléfono (Puerto Rico) *</label>
            <input type="tel" id="order-phone" class="order-form-input" placeholder="787-555-0123" required>
          </div>
          <div class="order-form-group">
            <label class="order-form-label" for="order-notes">Notas</label>
            <textarea id="order-notes" class="order-form-textarea" placeholder="Instrucciones de entrega, referencias, etc."></textarea>
          </div>
          <!-- Campo trampa anti-spam -->
          <div class="order-form-honeypot" aria-hidden="true">
            <label for="order-website">Sitio web</label>
            <input type="text" id="order-website" name="website" tabindex="-1" autocomplete="off">
          </div>
          <button type="submit" class="btn order-form-submit" id="order-submit-btn">Confirmar Pedido</button>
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
  itemKey(productId, paintId) {
    return `${productId}:${paintId ?? ''}`;
  },

  findItem(key) {
    return this.items.find(i => i.key === String(key));
  },

  // paint = fila de la tabla "paints" (o null si el producto no tiene pinturas)
  addItem(product, paint = null) {
    const key = this.itemKey(product.id, paint?.id);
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
        // Precio de referencia; el precio final lo calcula el servidor
        price: (Number(product.price) || 0) + (Number(paint?.extra_price) || 0),
        image: product.images?.[0] || 'assets/hero-banner.jpg',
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
    return this.items.map(item => ({ product_id: item.id, paint_id: item.paintId ?? null, qty: item.qty }));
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
    let shippingText = 'Selecciona municipio';
    this.shipping = { cost: 0, ok: false };

    if (this.municipalityId && this.items.length) {
      summaryEl.replaceChildren(
        this.summaryRow('Subtotal', `$${formatMoney(subtotal)}`),
        this.summaryRow('Envío', 'Calculando...')
      );
      this.shipping = await this.calculateShipping();
      if (request !== this.summaryRequest) return; // llegó una respuesta más nueva
      shippingText = this.shipping.ok ? `$${formatMoney(this.shipping.cost)}` : 'No disponible';
    }

    summaryEl.replaceChildren(
      this.summaryRow('Subtotal', `$${formatMoney(subtotal)}`),
      this.summaryRow('Envío', shippingText),
      this.summaryRow('Total', `$${formatMoney(subtotal + this.shipping.cost)}`, 'total')
    );

    checkoutBtn.disabled = this.items.length === 0 || !this.municipalityId || !this.shipping.ok;
  },

  renderItem(item) {
    return h('div', { className: 'cart-item', dataset: { key: item.key } },
      img(item.image, item.name, 'cart-item-image'),
      h('div', { className: 'cart-item-info' },
        h('span', { className: 'cart-item-name' }, item.name),
        item.paintName && h('span', { className: 'cart-item-price', style: { color: 'var(--ink-soft)' } }, `Pintura: ${item.paintName}`),
        h('span', { className: 'cart-item-price' }, `$${formatMoney(item.price)} c/u`)
      ),
      h('div', { className: 'cart-item-qty' },
        h('button', { className: 'cart-qty-btn', type: 'button', dataset: { action: 'decrease' }, 'aria-label': 'Disminuir' }, '−'),
        h('input', { type: 'number', className: 'cart-qty-input', value: String(item.qty), min: '1', max: '99', readOnly: true }),
        h('button', { className: 'cart-qty-btn', type: 'button', dataset: { action: 'increase' }, 'aria-label': 'Aumentar' }, '+')
      ),
      h('div', { className: 'cart-item-total' }, `$${formatMoney(Number(item.price) * item.qty)}`),
      h('button', { className: 'cart-item-remove', type: 'button', 'aria-label': 'Eliminar' }, '✕')
    );
  },

  render() {
    const bodyEl = this.dialog.querySelector('#cart-body');

    if (this.items.length === 0) {
      bodyEl.replaceChildren(h('div', { className: 'cart-empty' }, 'Tu carrito está vacío'));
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
      fillSelect(select, data || [], { placeholder: 'Selecciona un municipio' });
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
      this.setMessage(messageEl, THANKS, 'success');
      setTimeout(() => this.closeOrderForm(), 2000);
      return;
    }

    if (!name) return this.setMessage(messageEl, 'El nombre es requerido', 'error');
    if (!PHONE_REGEX.test(phone)) {
      return this.setMessage(messageEl, 'Formato de teléfono inválido. Use formato de Puerto Rico (ej: 787-555-0123)', 'error');
    }
    if (!this.municipalityId) return this.setMessage(messageEl, 'Selecciona un municipio para el envío', 'error');
    if (this.items.length === 0) return this.setMessage(messageEl, 'Tu carrito está vacío', 'error');

    submitBtn.disabled = true;
    submitBtn.textContent = 'Procesando...';

    try {
      // Precios, envío y total los calcula el servidor
      const { ok, data } = await invokeFunction('create-order', {
        customer_name: name,
        customer_phone: phone,
        notes,
        municipality_id: this.municipalityId,
        items: this.orderItems()
      });
      if (!ok) throw new Error(data.error || 'Error al crear el pedido');

      this.setMessage(messageEl, THANKS, 'success');
      this.items = [];
      this.saveToStorage();
      this.render();

      setTimeout(() => {
        this.closeOrderForm();
        form.reset();
        this.setMessage(messageEl, '');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Confirmar Pedido';
      }, 3000);
    } catch (error) {
      this.setMessage(messageEl, `Error: ${error.message}`, 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirmar Pedido';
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
