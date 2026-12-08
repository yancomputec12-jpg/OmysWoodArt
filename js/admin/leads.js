import supabase, { toWhatsAppNumber } from '../supabase-client.js';
import { h } from '../dom.js';
import { flashMessage } from './image-utils.js';

const STATE_LABELS = {
  nuevo: 'Nuevo',
  info_pendiente: 'Información pendiente',
  cotizacion_enviada: 'Cotización enviada',
  seguimiento_1: 'Seguimiento 1',
  seguimiento_2: 'Seguimiento 2',
  aprobado: 'Aprobado',
  en_produccion: 'En producción',
  entregado: 'Entregado',
  no_convertido: 'No convertido'
};
const LEAD_STATES = Object.keys(STATE_LABELS);

// Leads antiguos se guardaban con 'new'
const normalizeStatus = (s) => (s === 'new' || !STATE_LABELS[s] ? 'nuevo' : s);

const AdminLeads = {
  leads: [],
  currentFilter: '',
  initialized: false,

  async init() {
    if (!this.initialized) {
      this.bindEvents();
      this.initialized = true;
    }
    await this.loadLeads();
  },

  bindEvents() {
    document.getElementById('lead-status-filter')?.addEventListener('change', (e) => {
      this.currentFilter = e.target.value;
      this.render();
    });
    document.getElementById('lead-search')?.addEventListener('input', () => this.applySearch());
    document.getElementById('leads-refresh-btn')?.addEventListener('click', () => this.loadLeads());
    const tbody = document.getElementById('leads-tbody');
    tbody?.addEventListener('change', (e) => {
      if (e.target.matches('.lead-status-select')) this.handleStatusChange(e);
    });
    tbody?.addEventListener('click', (e) => {
      const done = e.target.closest('.btn-lead-done');
      if (done) this.markDelivered(done);
      const details = e.target.closest('.btn-lead-details');
      if (details) this.showDetails(details.dataset.leadId);
    });

    // Ventana "Ver detalles"
    const modal = document.getElementById('lead-detail-modal');
    modal?.querySelector('.modal-close')?.addEventListener('click', () => modal.close());
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.close();
      const done = e.target.closest('.btn-lead-done');
      if (done) this.markDelivered(done).then(ok => { if (ok) modal.close(); });
    });
  },

  // La cotización guarda en "message" la línea "Producto: X (Pintura: Y)" + el mensaje del cliente
  parseMessage(lead) {
    const lines = String(lead.message || '').split('\n');
    let productLine = '';
    if (lines[0]?.startsWith('Producto:')) productLine = lines.shift();
    const paint = productLine.match(/\(Pintura: ([^)]+)\)/)?.[1] || '';
    const size = productLine.match(/\(Tamaño: ([^)]+)\)/)?.[1] || '';
    const productFromText = productLine.replace(/^Producto:\s*/, '')
      .replace(/\s*\((Pintura|Tamaño): [^)]+\)/g, '').trim();
    return {
      product: lead.products?.name || productFromText || '',
      size,
      paint,
      text: lines.join('\n').trim()
    };
  },

  detailRow(label, value, extraClass = '') {
    return h('div', { className: `lead-detail-row ${extraClass}`.trim() },
      h('span', { className: 'lead-detail-label' }, label),
      h('span', { className: 'lead-detail-value' }, value || '—'));
  },

  showDetails(leadId) {
    const lead = this.leads.find(l => String(l.id) === String(leadId));
    const modal = document.getElementById('lead-detail-modal');
    const body = document.getElementById('lead-detail-body');
    if (!lead || !modal || !body) return;

    const info = this.parseMessage(lead);
    const phone = lead.phone || '';
    const date = new Date(lead.created_at).toLocaleString('es-PR', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    document.getElementById('lead-detail-title').textContent = `Cotización de ${lead.name}`;
    body.replaceChildren(
      h('div', { className: 'lead-detail-section' },
        h('h3', {}, '🪵 Lo que pidió'),
        this.detailRow('Producto', info.product),
        info.size && this.detailRow('Tamaño', info.size),
        this.detailRow('Pintura / Color', info.paint || 'No eligió (o el producto no tiene pinturas)'),
        this.detailRow('Pueblo / Municipio', lead.municipalities?.name || 'No especificado')
      ),
      h('div', { className: 'lead-detail-section' },
        h('h3', {}, '💬 Mensaje del cliente'),
        h('p', { className: 'lead-detail-message' }, info.text || 'El cliente no escribió un mensaje.')
      ),
      h('div', { className: 'lead-detail-section' },
        h('h3', {}, '👤 Cliente'),
        this.detailRow('Nombre', lead.name),
        this.detailRow('Teléfono', phone ? h('a', { href: `tel:${phone.replace(/[^\d+]/g, '')}` }, phone) : ''),
        this.detailRow('Email', lead.email ? h('a', { href: `mailto:${lead.email}` }, lead.email) : ''),
        this.detailRow('Fecha', date),
        this.detailRow('Estado', STATE_LABELS[lead.status] || lead.status)
      ),
      h('div', { className: 'lead-detail-actions' },
        phone && h('a', {
          className: 'order-action-btn whatsapp',
          href: `https://wa.me/${toWhatsAppNumber(phone)}?text=${encodeURIComponent(this.getWhatsAppMessage(lead))}`,
          target: '_blank', rel: 'noopener noreferrer'
        }, '💬 WhatsApp'),
        phone && h('a', { className: 'order-action-btn call', href: `tel:${phone.replace(/[^\d+]/g, '')}` }, '📞 Llamar'),
        lead.status !== 'entregado' && h('button', {
          type: 'button', className: 'btn-lead-done', dataset: { leadId: String(lead.id) }
        }, '✓ Marcar como entregado')
      )
    );

    modal.showModal();
  },

  async loadLeads() {
    try {
      const { data, error } = await supabase
        .from('leads')
        .select(`
          id, name, email, phone, message, product_id, municipality_id, status, active, created_at,
          products:product_id (name),
          municipalities:municipality_id (name)
        `)
        .order('created_at', { ascending: false });
      if (error) throw error;
      this.leads = (data || []).map(l => ({ ...l, status: normalizeStatus(l.status) }));
      this.render();
    } catch (error) {
      console.error('Error loading leads:', error);
      this.showMessage('Error al cargar cotizaciones', 'error');
    }
  },

  // La búsqueda se mantiene aunque cambie el filtro de estado
  applySearch() {
    const term = (document.getElementById('lead-search')?.value || '').toLowerCase();
    document.querySelectorAll('#leads-tbody tr').forEach(row => {
      const haystack = `${row.dataset.name} ${row.dataset.email} ${row.dataset.phone}`.toLowerCase();
      row.style.display = haystack.includes(term) ? '' : 'none';
    });
  },

  render() {
    const tbody = document.getElementById('leads-tbody');
    const empty = document.getElementById('leads-empty');
    if (!tbody) return;

    // "Todos los estados" oculta las entregadas; se ven eligiendo el filtro "Entregado"
    const filtered = this.currentFilter
      ? this.leads.filter(l => l.status === this.currentFilter)
      : this.leads.filter(l => l.status !== 'entregado');

    if (empty) empty.style.display = filtered.length ? 'none' : 'block';
    tbody.replaceChildren(...filtered.map(lead => this.renderLeadRow(lead)));
    this.applySearch();
  },

  renderLeadRow(lead) {
    const phone = lead.phone || '';
    const email = lead.email || '';
    const createdAt = new Date(lead.created_at).toLocaleString('es-PR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const disabledStyle = phone ? null : { opacity: '0.5', pointerEvents: 'none' };

    const select = h('select', { className: `lead-status-select status-${lead.status}`, dataset: { leadId: String(lead.id) } },
      LEAD_STATES.map(s => h('option', { value: s }, STATE_LABELS[s])));
    select.value = lead.status;

    return h('tr', { dataset: { id: String(lead.id), name: lead.name || '', email, phone } },
      h('td', { className: 'col-date' }, createdAt),
      h('td', { className: 'col-name', title: lead.message || '' },
        h('span', { className: 'lead-name' }, lead.name),
        // Botones visibles junto al nombre (las columnas de la derecha pueden quedar fuera de pantalla)
        h('span', { className: 'lead-name-actions' },
          h('button', {
            type: 'button',
            className: 'btn-lead-details',
            dataset: { leadId: String(lead.id) },
            title: 'Ver lo que pidió: producto, color, pueblo y mensaje'
          }, '📋 Ver detalles'),
          lead.status !== 'entregado' && h('button', {
            type: 'button',
            className: 'btn-lead-done',
            dataset: { leadId: String(lead.id) },
            title: 'Marcar como entregado y quitar de la lista'
          }, '✓ Entregado')
        )
      ),
      h('td', { className: 'col-contact' },
        phone ? h('a', { href: `tel:${phone.replace(/[^\d+]/g, '')}` }, phone) : '—',
        email && [h('br'), h('a', { href: `mailto:${email}` }, email)]
      ),
      h('td', { className: 'col-product' }, lead.products?.name || '—'),
      h('td', { className: 'col-municipality' }, lead.municipalities?.name || '—'),
      h('td', { className: 'col-status' }, select),
      h('td', { className: 'col-actions' },
        h('a', {
          href: `https://wa.me/${toWhatsAppNumber(phone)}?text=${encodeURIComponent(this.getWhatsAppMessage(lead))}`,
          target: '_blank', rel: 'noopener noreferrer', className: 'btn-icon', 'aria-label': 'WhatsApp', style: disabledStyle
        }, '💬'),
        h('a', { href: `tel:${phone.replace(/[^\d+]/g, '')}`, className: 'btn-icon', 'aria-label': 'Llamar', style: disabledStyle }, '📞')
      )
    );
  },

  async handleStatusChange(e) {
    const select = e.target;
    const leadId = select.dataset.leadId;
    const newStatus = select.value;
    const lead = this.leads.find(l => String(l.id) === leadId);
    select.disabled = true;

    try {
      const { error } = await supabase.from('leads').update({ status: newStatus }).eq('id', leadId);
      if (error) throw error;

      if (lead) lead.status = newStatus;
      select.className = `lead-status-select status-${newStatus}`;
      this.showMessage(`Estado actualizado a "${STATE_LABELS[newStatus]}"`, 'success');
      const leavesView = this.currentFilter
        ? this.currentFilter !== newStatus
        : newStatus === 'entregado';
      if (leavesView) this.render();
    } catch (error) {
      console.error('Error updating lead status:', error);
      if (lead) select.value = lead.status;
      this.showMessage(`Error: ${error.message}`, 'error');
    } finally {
      select.disabled = false;
    }
  },

  // Botón "✓ Entregado": guarda el estado y quita la cotización de la lista
  async markDelivered(btn) {
    const leadId = btn.dataset.leadId;
    const lead = this.leads.find(l => String(l.id) === leadId);
    const name = lead?.name || 'este cliente';
    if (!confirm(`¿Marcar la cotización de ${name} como entregada?\n\nSe quitará de la lista (podrás verla en el filtro "Entregado").`)) return false;

    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Guardando...';
    try {
      const { error } = await supabase.from('leads').update({ status: 'entregado' }).eq('id', leadId);
      if (error) throw error;

      if (lead) lead.status = 'entregado';
      const row = btn.closest('tr');
      row?.classList.add('lead-row-leaving');
      setTimeout(() => this.render(), 300);
      this.showMessage(`Cotización de ${name} marcada como entregada`, 'success');
      return true;
    } catch (error) {
      console.error('Error marking lead delivered:', error);
      btn.disabled = false;
      btn.textContent = originalText;
      this.showMessage(`Error: ${error.message}`, 'error');
      return false;
    }
  },

  getWhatsAppMessage(lead) {
    const product = lead.products?.name || 'nuestros productos';
    return `Hola ${lead.name},\n\nGracias por tu interés en ${product}.\n\nTe contactamos de Omy's Wood Art para dar seguimiento a tu cotización.\n\n¡Saludos!`;
  },

  showMessage(message, type) {
    flashMessage('leads-message', message, type);
  }
};

window.AdminLeads = AdminLeads;
export default AdminLeads;
