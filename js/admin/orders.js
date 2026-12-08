import supabase, { formatMoney, toWhatsAppNumber } from '../supabase-client.js';
import { h } from '../dom.js';

const STATUSES = [
  ['pendiente', 'Pendiente'],
  ['confirmado', 'Confirmado'],
  ['en_produccion', 'En producción'],
  ['entregado', 'Entregado'],
  ['cancelado', 'Cancelado']
];

const AdminOrders = {
  orders: [],
  currentFilter: '',
  initialized: false,
  refreshTimer: null,

  async init() {
    const isAdmin = await this.checkAdminAuth();
    if (!isAdmin) {
      this.showAccessDenied();
      return;
    }
    if (!this.initialized) {
      this.bindEvents();
      this.initialized = true;
    }
    await this.loadOrders();
    this.startAutoRefresh();
  },

  async checkAdminAuth() {
    try {
      const { data, error } = await supabase.rpc('is_admin');
      if (error) throw error;
      return data === true;
    } catch (error) {
      console.error('Error checking admin auth:', error);
      return false;
    }
  },

  showAccessDenied() {
    const listEl = document.getElementById('orders-list');
    const emptyEl = document.getElementById('orders-empty');
    if (listEl) listEl.replaceChildren();
    if (emptyEl) {
      emptyEl.style.display = 'block';
      emptyEl.replaceChildren(h('p', {}, 'Acceso denegado. Solo administradores.'));
    }
  },

  bindEvents() {
    const statusFilter = document.getElementById('status-filter');
    if (statusFilter) {
      statusFilter.addEventListener('change', (e) => {
        this.currentFilter = e.target.value;
        this.render();
      });
    }

    // Delegación: un solo listener para todas las tarjetas
    const listEl = document.getElementById('orders-list');
    if (listEl) {
      listEl.addEventListener('change', (e) => {
        if (e.target.matches('.order-status-select')) this.handleStatusChange(e);
      });
      listEl.addEventListener('input', (e) => {
        if (!e.target.matches('.order-notes-textarea')) return;
        clearTimeout(e.target._saveTimer);
        e.target._saveTimer = setTimeout(() => this.handleNotesChange(e), 500);
      });
    }
  },

  async loadOrders() {
    // No refrescar mientras se escriben notas (se perdería el texto)
    if (document.activeElement?.matches?.('.order-notes-textarea')) return;
    const query = (itemFields) => supabase
      .from('orders')
      .select(`
        id, customer_name, customer_phone, notes, municipality_id,
        subtotal, shipping_cost, total, status, admin_notes, created_at,
        order_items ( ${itemFields} ),
        municipalities ( name )
      `)
      .order('created_at', { ascending: false });
    try {
      // Con el tamaño; si la columna size_name aún no existe en Supabase, sin ella
      let result = await query('product_name, size_name, paint_name, unit_price, qty');
      if (result.error && /size_name/.test(result.error.message || '')) {
        result = await query('product_name, paint_name, unit_price, qty');
      }
      const { data, error } = result;
      if (error) throw error;
      this.orders = data || [];
      this.render();
    } catch (error) {
      console.error('Error loading orders:', error);
    }
  },

  startAutoRefresh() {
    if (this.refreshTimer) return;
    this.refreshTimer = setInterval(() => {
      const section = document.getElementById('orders-section');
      if (section && section.style.display !== 'none') this.loadOrders();
    }, 30000);
  },

  stop() {
    clearInterval(this.refreshTimer);
    this.refreshTimer = null;
  },

  getFilteredOrders() {
    if (!this.currentFilter) return this.orders;
    return this.orders.filter(o => o.status === this.currentFilter);
  },

  render() {
    const listEl = document.getElementById('orders-list');
    const emptyEl = document.getElementById('orders-empty');
    const filtered = this.getFilteredOrders();

    if (emptyEl) emptyEl.replaceChildren(h('p', {}, 'No hay pedidos'));

    if (filtered.length === 0) {
      if (listEl) listEl.replaceChildren();
      if (emptyEl) emptyEl.style.display = 'block';
      return;
    }

    if (emptyEl) emptyEl.style.display = 'none';
    if (listEl) listEl.replaceChildren(...filtered.map(order => this.renderOrderCard(order)));
  },

  infoRow(label, valueNode) {
    return h('div', { className: 'order-info-row' },
      h('span', { className: 'order-info-label' }, label),
      h('span', { className: 'order-info-value' }, valueNode));
  },

  renderOrderCard(order) {
    const municipality = order.municipalities?.name || 'Desconocido';
    const items = order.order_items || [];
    const phone = order.customer_phone || '';
    const createdAt = new Date(order.created_at).toLocaleString('es-PR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const status = STATUSES.some(([v]) => v === order.status) ? order.status : 'pendiente';

    const select = h('select', { className: `order-status-select status-${status}`, dataset: { orderId: String(order.id) } },
      STATUSES.map(([value, label]) => h('option', { value }, label)));
    select.value = status;

    return h('div', { className: 'order-card', dataset: { orderId: String(order.id) } },
      h('div', { className: 'order-card-header' },
        h('span', { className: 'order-card-id' }, `#${order.id} · ${createdAt}`),
        h('div', { className: 'order-card-status' }, select)
      ),
      h('div', { className: 'order-card-body' },
        this.infoRow('Cliente:', order.customer_name),
        this.infoRow('Teléfono:', h('a', { href: `tel:${phone.replace(/[^\d+]/g, '')}` }, phone)),
        this.infoRow('Municipio:', municipality),
        order.notes && this.infoRow('Notas del cliente:', order.notes),
        h('div', { className: 'order-products' },
          items.map(item => h('div', { className: 'order-product-item' },
            h('span', { className: 'order-product-name' },
              [item.product_name, item.size_name && `Tamaño: ${item.size_name}`, item.paint_name && `Pintura: ${item.paint_name}`]
                .filter(Boolean).join(' — ')),
            h('span', { className: 'order-product-qty' }, `x${item.qty} · $${formatMoney(item.unit_price)}`)
          ))
        ),
        h('div', { className: 'order-total' }, h('span', {}, 'Total:'), h('span', {}, `$${formatMoney(order.total)}`)),
        h('div', { className: 'order-actions' },
          h('a', { href: `tel:${phone.replace(/[^\d+]/g, '')}`, className: 'order-action-btn call' }, '📞 Llamar'),
          h('a', {
            href: `https://wa.me/${toWhatsAppNumber(phone)}?text=${encodeURIComponent(this.getWhatsAppMessage(order))}`,
            target: '_blank', rel: 'noopener noreferrer', className: 'order-action-btn whatsapp'
          }, '💬 WhatsApp')
        ),
        h('div', { className: 'order-notes' },
          h('label', { className: 'order-notes-label' }, 'Notas internas'),
          h('textarea', {
            className: 'order-notes-textarea',
            dataset: { orderId: String(order.id) },
            placeholder: 'Notas internas para el equipo...',
            value: order.admin_notes || ''
          })
        )
      )
    );
  },

  getWhatsAppMessage(order) {
    const items = order.order_items || [];
    const itemsText = items
      .map(i => `• ${i.product_name}${i.size_name ? ` – ${i.size_name}` : ''}${i.paint_name ? ` (${i.paint_name})` : ''} x${i.qty}`)
      .join('\n');
    const statusLabel = (STATUSES.find(([v]) => v === order.status) || [])[1] || order.status;
    return `Hola ${order.customer_name},\n\nTu pedido #${order.id}:\n${itemsText}\n\nTotal: $${formatMoney(order.total)}\n\nEstado: ${statusLabel}\n\nGracias por confiar en Omy's Wood Art.`;
  },

  async handleStatusChange(e) {
    const select = e.target;
    const orderId = select.dataset.orderId;
    const newStatus = select.value;
    const order = this.orders.find(o => String(o.id) === orderId);
    select.disabled = true;

    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: newStatus })
        .eq('id', orderId);
      if (error) throw error;

      if (order) order.status = newStatus;
      select.className = `order-status-select status-${newStatus}`;
      if (this.currentFilter && this.currentFilter !== newStatus) this.render();
    } catch (error) {
      console.error('Error updating status:', error);
      if (order) select.value = order.status;
      alert('Error al actualizar estado');
    } finally {
      select.disabled = false;
    }
  },

  async handleNotesChange(e) {
    const orderId = e.target.dataset.orderId;
    const notes = e.target.value;

    try {
      const { error } = await supabase
        .from('orders')
        .update({ admin_notes: notes })
        .eq('id', orderId);
      if (error) throw error;

      const order = this.orders.find(o => String(o.id) === orderId);
      if (order) order.admin_notes = notes;
    } catch (error) {
      console.error('Error updating notes:', error);
    }
  }
};

window.AdminOrders = AdminOrders;
export default AdminOrders;
