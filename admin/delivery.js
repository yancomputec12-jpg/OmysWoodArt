import supabase from '../supabase-client.js';
import { h, fillSelect } from '../dom.js';
import { flashMessage } from './image-utils.js';

const round2 = (n) => Math.round(n * 100) / 100;

const AdminDelivery = {
  municipalities: [],
  regions: [], // derivadas de la columna "region" de la BD
  deliverySettings: {},
  initialized: false,

  async init() {
    if (!this.initialized) {
      this.bindEvents();
      this.initialized = true;
    }
    await this.loadMunicipalities();
    await this.loadDeliverySettings();
  },

  bindEvents() {
    const on = (id, event, fn) => document.getElementById(id)?.addEventListener(event, fn);
    on('municipality-search', 'input', () => this.applyFilters());
    on('region-filter', 'change', () => this.applyFilters());
    on('bulk-edit-btn', 'click', () => this.openBulkEditModal());
    on('bulk-edit-form', 'submit', (e) => this.handleBulkEdit(e));
    on('cancel-bulk-btn', 'click', () => this.closeBulkEditModal());
    on('delivery-settings-form', 'submit', (e) => this.handleSettingsSubmit(e));
    on('toggle-all-active', 'change', (e) => this.toggleAllActive(e.target.checked));

    const bulkModal = document.getElementById('bulk-edit-modal');
    bulkModal?.addEventListener('click', (e) => {
      if (e.target === bulkModal) this.closeBulkEditModal();
    });

    // Delegación en la tabla
    const tbody = document.getElementById('municipalities-tbody');
    tbody?.addEventListener('change', (e) => {
      if (e.target.matches('.active-toggle')) this.toggleMunicipalityActive(e);
      if (e.target.matches('.price-input')) this.saveMunicipalityPrice(e);
    });
    tbody?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('.price-input')) e.target.blur();
    });
  },

  async loadMunicipalities() {
    try {
      const { data, error } = await supabase
        .from('municipalities')
        .select('id, name, base_price, active, region')
        .order('name', { ascending: true });
      if (error) throw error;

      this.municipalities = (data || []).map(m => ({ ...m, base_price: Number(m.base_price) || 0 }));
      this.regions = [...new Set(this.municipalities.map(m => m.region || 'Otra'))].sort();
      fillSelect(document.getElementById('region-filter'), this.regions.map(r => ({ id: r, name: r })),
        { placeholder: 'Todas las regiones' });
      this.renderMunicipalities();
    } catch (error) {
      console.error('Error loading municipalities:', error);
      this.showMessage('Error al cargar municipios', 'error');
    }
  },

  async loadDeliverySettings() {
    try {
      const { data, error } = await supabase
        .from('delivery_settings')
        .select('key, value')
        .eq('active', true);
      if (error) throw error;

      this.deliverySettings = (data || []).reduce((acc, s) => {
        acc[s.key] = parseFloat(s.value) || 0;
        return acc;
      }, {});
      this.populateSettingsForm();
    } catch (error) {
      console.error('Error loading delivery settings:', error);
    }
  },

  // Búsqueda y región se combinan
  applyFilters() {
    const term = (document.getElementById('municipality-search')?.value || '').toLowerCase();
    const region = document.getElementById('region-filter')?.value || '';
    document.querySelectorAll('#municipalities-tbody tr').forEach(row => {
      const matches = row.dataset.name.toLowerCase().includes(term) && (!region || row.dataset.region === region);
      row.style.display = matches ? '' : 'none';
    });
  },

  renderMunicipalities() {
    const tbody = document.getElementById('municipalities-tbody');
    const empty = document.getElementById('municipalities-empty');
    if (!tbody) return;

    if (empty) empty.style.display = this.municipalities.length ? 'none' : 'block';

    tbody.replaceChildren(...this.municipalities.map(m => {
      const region = m.region || 'Otra';
      return h('tr', { dataset: { id: String(m.id), name: m.name, region } },
        h('td', { className: 'col-name' }, m.name),
        h('td', { className: 'col-region' }, region),
        h('td', { className: 'col-price' },
          h('input', {
            type: 'number', className: 'price-input', value: m.base_price.toFixed(2),
            step: '0.01', min: '0', disabled: !m.active,
            dataset: { id: String(m.id) }, 'aria-label': `Precio base para ${m.name}`
          })
        ),
        h('td', { className: 'col-active' },
          h('label', { className: 'toggle-switch' },
            h('input', { type: 'checkbox', className: 'active-toggle', checked: !!m.active, dataset: { id: String(m.id) } }),
            h('span', { className: 'toggle-slider' })
          )
        )
      );
    }));

    const toggleAll = document.getElementById('toggle-all-active');
    if (toggleAll) toggleAll.checked = this.municipalities.length > 0 && this.municipalities.every(m => m.active);
    this.applyFilters();
  },

  findMunicipality(id) {
    return this.municipalities.find(m => String(m.id) === String(id));
  },

  async saveMunicipalityPrice(e) {
    const input = e.target;
    const mun = this.findMunicipality(input.dataset.id);
    const previous = mun ? mun.base_price : 0;
    const price = round2(parseFloat(input.value));

    if (isNaN(price) || price < 0) {
      input.value = previous.toFixed(2);
      this.showMessage('Precio inválido', 'error');
      return;
    }
    if (price === previous) {
      input.value = price.toFixed(2);
      return;
    }

    input.disabled = true;
    try {
      const { error } = await supabase.from('municipalities').update({ base_price: price }).eq('id', input.dataset.id);
      if (error) throw error;

      if (mun) mun.base_price = price;
      input.value = price.toFixed(2);
      this.showMessage(`Precio actualizado: $${price.toFixed(2)}`, 'success');
    } catch (error) {
      console.error('Error updating price:', error);
      input.value = previous.toFixed(2);
      this.showMessage(`Error: ${error.message}`, 'error');
    } finally {
      input.disabled = !(mun ? mun.active : true);
    }
  },

  async toggleMunicipalityActive(e) {
    const toggle = e.target;
    const id = toggle.dataset.id;
    const active = toggle.checked;
    const mun = this.findMunicipality(id);
    toggle.disabled = true;

    try {
      const { error } = await supabase.from('municipalities').update({ active }).eq('id', id);
      if (error) throw error;

      if (mun) mun.active = active;
      const priceInput = document.querySelector(`.price-input[data-id="${CSS.escape(id)}"]`);
      if (priceInput) priceInput.disabled = !active;

      this.showMessage(`${mun?.name || 'Municipio'} ${active ? 'activado' : 'desactivado'}`, 'success');
    } catch (error) {
      console.error('Error toggling active:', error);
      toggle.checked = !active;
      this.showMessage(`Error: ${error.message}`, 'error');
    } finally {
      toggle.disabled = false;
    }
  },

  async toggleAllActive(active) {
    const ids = this.municipalities.map(m => m.id);
    if (!ids.length) return;
    const toggles = document.querySelectorAll('.active-toggle');
    toggles.forEach(t => { t.disabled = true; });

    try {
      const { error } = await supabase.from('municipalities').update({ active }).in('id', ids);
      if (error) throw error;

      this.municipalities.forEach(m => { m.active = active; });
      this.renderMunicipalities();
      this.showMessage(`${ids.length} municipios ${active ? 'activados' : 'desactivados'}`, 'success');
    } catch (error) {
      console.error('Error bulk toggling:', error);
      const toggleAll = document.getElementById('toggle-all-active');
      if (toggleAll) toggleAll.checked = !active;
      toggles.forEach(t => { t.disabled = false; });
      this.showMessage(`Error: ${error.message}`, 'error');
    }
  },

  openBulkEditModal() {
    const regionSelect = document.getElementById('bulk-region-select');
    const percentInput = document.getElementById('bulk-percent');
    const count = (r) => this.municipalities.filter(m => (m.region || 'Otra') === r).length;

    fillSelect(regionSelect, this.regions.map(r => ({ id: r, name: `${r} (${count(r)} municipios)` })),
      { placeholder: 'Selecciona región' });
    if (regionSelect) regionSelect.value = '';
    if (percentInput) percentInput.value = '';
    document.getElementById('bulk-edit-modal')?.showModal();
  },

  closeBulkEditModal() {
    document.getElementById('bulk-edit-modal')?.close();
  },

  async handleBulkEdit(e) {
    e.preventDefault();
    const region = document.getElementById('bulk-region-select').value;
    const percent = parseFloat(document.getElementById('bulk-percent').value);
    const submitBtn = document.getElementById('bulk-submit-btn');

    if (!region) return this.showMessage('Selecciona una región', 'error');
    if (isNaN(percent)) return this.showMessage('Porcentaje inválido', 'error');

    const targets = this.municipalities.filter(m => (m.region || 'Otra') === region && m.active);
    if (!targets.length) return this.showMessage('No hay municipios activos en esa región', 'error');

    submitBtn.disabled = true;
    submitBtn.textContent = 'Aplicando...';

    try {
      const updates = targets.map(m => ({ m, price: Math.max(0, round2(m.base_price * (1 + percent / 100))) }));
      const results = await Promise.all(updates.map(({ m, price }) =>
        supabase.from('municipalities').update({ base_price: price }).eq('id', m.id)));

      // Actualiza solo los que se guardaron bien
      results.forEach((r, i) => { if (!r.error) updates[i].m.base_price = updates[i].price; });
      this.renderMunicipalities();

      const failed = results.filter(r => r.error);
      if (failed.length) throw failed[0].error;

      this.closeBulkEditModal();
      this.showMessage(`${targets.length} precios actualizados (${percent > 0 ? '+' : ''}${percent}%)`, 'success');
    } catch (error) {
      console.error('Error bulk editing:', error);
      this.showMessage(`Error: ${error.message}`, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Aplicar';
    }
  },

  populateSettingsForm() {
    const fields = {
      'weight-surcharge': this.deliverySettings.weight_surcharge_per_kg || 0,
      'size-surcharge': this.deliverySettings.size_surcharge_per_cm3 || 0,
      'min-delivery': this.deliverySettings.min_delivery || 0,
      'free-delivery-over': this.deliverySettings.free_delivery_over || 0
    };
    Object.entries(fields).forEach(([id, value]) => {
      const input = document.getElementById(id);
      if (input) input.value = value;
    });
  },

  async handleSettingsSubmit(e) {
    e.preventDefault();
    const submitBtn = document.getElementById('settings-submit-btn');
    const read = (id) => Math.max(0, parseFloat(document.getElementById(id).value) || 0);
    const settings = {
      weight_surcharge_per_kg: read('weight-surcharge'),
      size_surcharge_per_cm3: read('size-surcharge'),
      min_delivery: read('min-delivery'),
      free_delivery_over: read('free-delivery-over')
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';

    try {
      const rows = Object.entries(settings).map(([key, value]) => ({
        key, value: String(value), active: true, updated_at: new Date().toISOString()
      }));
      const { error } = await supabase.from('delivery_settings').upsert(rows, { onConflict: 'key' });
      if (error) throw error;

      this.deliverySettings = settings;
      this.showMessage('Ajustes de envío guardados', 'success');
    } catch (error) {
      console.error('Error saving settings:', error);
      this.showMessage(`Error: ${error.message}`, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Guardar Ajustes';
    }
  },

  showMessage(message, type) {
    flashMessage('delivery-message', message, type);
  }
};

window.AdminDelivery = AdminDelivery;
export default AdminDelivery;
