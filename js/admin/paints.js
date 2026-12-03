// Admin → Productos → "Pinturas y colores": añadir, editar (nombre, color, precio extra),
// ocultar/mostrar, ordenar y borrar las pinturas de la tabla "paints".
// Los cambios se guardan solos al salir de cada campo (o al pulsar Enter).
import supabase, { formatMoney } from '../supabase-client.js';
import { h } from '../dom.js';
import { flashMessage } from './image-utils.js';

const HEX = /^#[0-9a-f]{6}$/i;
const round2 = (n) => Math.round(n * 100) / 100;

const AdminPaints = {
  paints: [],
  initialized: false,

  $(id) {
    return document.getElementById(id);
  },

  async open() {
    if (!this.initialized) {
      this.bindEvents();
      this.initialized = true;
    }
    this.$('paints-modal')?.showModal();
    await this.load();
  },

  bindEvents() {
    const modal = this.$('paints-modal');
    modal?.querySelector('.modal-close')?.addEventListener('click', () => modal.close());
    modal?.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });

    this.$('paint-add-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.create();
    });

    const list = this.$('paints-list');
    list?.addEventListener('change', (e) => {
      const row = e.target.closest('.paint-row');
      if (!row) return;
      const paint = this.find(row.dataset.id);
      if (!paint) return;
      if (e.target.matches('.paint-name-input')) this.saveName(paint, e.target);
      if (e.target.matches('.paint-color-input')) this.saveColor(paint, e.target, row);
      if (e.target.matches('.paint-price-input')) this.savePrice(paint, e.target);
      if (e.target.matches('.paint-order-input')) this.saveOrder(paint, e.target);
      if (e.target.matches('.paint-active-toggle')) this.saveActive(paint, e.target, row);
    });
    // Vista previa del color mientras se elige
    list?.addEventListener('input', (e) => {
      if (e.target.matches('.paint-color-input')) {
        e.target.closest('.paint-color-pick').style.backgroundColor = e.target.value;
      }
    });
    list?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input[type="text"], input[type="number"]')) {
        e.preventDefault();
        e.target.blur();
      }
    });
    list?.addEventListener('click', (e) => {
      const btn = e.target.closest('.paint-delete-btn');
      if (btn) this.remove(this.find(btn.closest('.paint-row').dataset.id));
    });

    this.$('paint-new-color')?.addEventListener('input', (e) => {
      e.target.closest('.paint-color-pick').style.backgroundColor = e.target.value;
    });
  },

  async load() {
    try {
      const { data, error } = await supabase
        .from('paints')
        .select('id, name, color_hex, extra_price, active, sort_order')
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true });
      if (error) throw error;
      this.paints = (data || []).map(p => ({ ...p, extra_price: Number(p.extra_price) || 0 }));
      this.render();
    } catch (error) {
      console.error('Error loading paints:', error);
      this.showMessage('Error al cargar las pinturas', 'error');
    }
  },

  find(id) {
    return this.paints.find(p => String(p.id) === String(id));
  },

  render() {
    const list = this.$('paints-list');
    const empty = this.$('paints-empty');
    if (!list) return;
    if (empty) empty.style.display = this.paints.length ? 'none' : 'block';

    list.replaceChildren(...this.paints.map(p => {
      const color = HEX.test(p.color_hex || '') ? p.color_hex : '#C8A27A';
      return h('div', { className: `paint-row${p.active ? '' : ' is-hidden'}`, dataset: { id: String(p.id) } },
        h('label', { className: 'paint-color-pick', style: { backgroundColor: color }, title: 'Cambiar color' },
          h('input', { type: 'color', className: 'paint-color-input', value: color, 'aria-label': `Color de ${p.name}` })
        ),
        h('div', { className: 'paint-row-main' },
          h('input', { type: 'text', className: 'paint-name-input', value: p.name, maxLength: 50, 'aria-label': 'Nombre del color' }),
          h('span', { className: 'paint-row-hint' }, p.extra_price > 0 ? `Suma $${formatMoney(p.extra_price)} al precio` : 'Sin costo extra')
        ),
        h('label', { className: 'paint-price-field', title: 'Precio extra' },
          h('span', {}, '+$'),
          h('input', { type: 'number', className: 'paint-price-input', value: p.extra_price.toFixed(2), min: '0', step: '0.01', 'aria-label': `Precio extra de ${p.name}` })
        ),
        h('label', { className: 'paint-small-field', title: 'Orden en que aparece' },
          h('span', {}, 'Orden'),
          h('input', { type: 'number', className: 'paint-order-input', value: String(p.sort_order ?? 0), min: '0', 'aria-label': `Orden de ${p.name}` })
        ),
        h('label', { className: 'paint-small-field', title: 'Mostrar en la página' },
          h('span', {}, 'Visible'),
          h('span', { className: 'toggle-switch' },
            h('input', { type: 'checkbox', className: 'paint-active-toggle', checked: !!p.active, 'aria-label': `Mostrar ${p.name}` }),
            h('span', { className: 'toggle-slider' })
          )
        ),
        h('button', { type: 'button', className: 'btn-icon btn-delete paint-delete-btn', 'aria-label': `Borrar ${p.name}`, title: 'Borrar' }, '🗑️')
      );
    }));
  },

  async create() {
    const nameInput = this.$('paint-new-name');
    const name = nameInput.value.trim();
    const color = this.$('paint-new-color').value;
    const price = round2(Math.max(0, parseFloat(this.$('paint-new-price').value) || 0));

    if (!name) return this.showMessage('Escribe el nombre del color', 'error');
    if (this.paints.some(p => p.name.toLowerCase() === name.toLowerCase())) {
      return this.showMessage(`Ya existe el color "${name}"`, 'error');
    }

    const btn = this.$('paint-add-btn');
    btn.disabled = true;
    try {
      const nextOrder = this.paints.reduce((max, p) => Math.max(max, p.sort_order || 0), 0) + 1;
      const { data, error } = await supabase.from('paints')
        .insert({ name, color_hex: color, extra_price: price, active: true, sort_order: nextOrder })
        .select('id, name, color_hex, extra_price, active, sort_order')
        .single();
      if (error) throw error;

      this.paints.push({ ...data, extra_price: Number(data.extra_price) || 0 });
      this.render();
      nameInput.value = '';
      this.$('paint-new-price').value = '0';
      this.showMessage(`Color "${name}" añadido`, 'success');
    } catch (error) {
      console.error('Error creating paint:', error);
      this.showMessage(`Error: ${error.message}`, 'error');
    } finally {
      btn.disabled = false;
    }
  },

  async save(paint, changes, revert, successText) {
    try {
      const { error } = await supabase.from('paints').update(changes).eq('id', paint.id);
      if (error) throw error;
      Object.assign(paint, changes);
      this.showMessage(successText, 'success');
      return true;
    } catch (error) {
      console.error('Error saving paint:', error);
      revert();
      this.showMessage(`Error: ${error.message}`, 'error');
      return false;
    }
  },

  async saveName(paint, input) {
    const name = input.value.trim();
    if (name === paint.name) return;
    if (!name) {
      input.value = paint.name;
      return this.showMessage('El nombre no puede quedar vacío', 'error');
    }
    await this.save(paint, { name }, () => { input.value = paint.name; }, `Nombre guardado: "${name}"`);
  },

  async saveColor(paint, input, row) {
    const color = input.value;
    if (!HEX.test(color) || color.toLowerCase() === String(paint.color_hex).toLowerCase()) return;
    await this.save(paint, { color_hex: color }, () => {
      input.value = paint.color_hex;
      row.querySelector('.paint-color-pick').style.backgroundColor = paint.color_hex;
    }, `Color de "${paint.name}" guardado`);
  },

  async savePrice(paint, input) {
    const price = round2(parseFloat(input.value));
    if (isNaN(price) || price < 0) {
      input.value = paint.extra_price.toFixed(2);
      return this.showMessage('Precio inválido', 'error');
    }
    if (price === paint.extra_price) {
      input.value = price.toFixed(2);
      return;
    }
    const ok = await this.save(paint, { extra_price: price }, () => { input.value = paint.extra_price.toFixed(2); },
      price > 0 ? `"${paint.name}" ahora suma $${formatMoney(price)}` : `"${paint.name}" ahora no tiene costo extra`);
    if (ok) this.render();
  },

  async saveOrder(paint, input) {
    const order = Math.max(0, parseInt(input.value) || 0);
    if (order === paint.sort_order) return;
    const ok = await this.save(paint, { sort_order: order }, () => { input.value = paint.sort_order; }, 'Orden guardado');
    if (ok) {
      this.paints.sort((a, b) => (a.sort_order - b.sort_order) || (a.id - b.id));
      this.render();
    }
  },

  async saveActive(paint, input, row) {
    const active = input.checked;
    const ok = await this.save(paint, { active }, () => { input.checked = !active; },
      active ? `"${paint.name}" se muestra en la página` : `"${paint.name}" oculto en la página`);
    if (ok) row.classList.toggle('is-hidden', !active);
  },

  async remove(paint) {
    if (!paint) return;
    if (!confirm(`¿Borrar el color "${paint.name}"?\n\nSi solo quieres dejar de ofrecerlo por un tiempo, mejor desactiva "Visible".\nLos pedidos anteriores conservan el nombre del color.`)) return;
    try {
      const { error } = await supabase.from('paints').delete().eq('id', paint.id);
      if (error) throw error;
      this.paints = this.paints.filter(p => p !== paint);
      this.render();
      this.showMessage(`Color "${paint.name}" borrado`, 'success');
    } catch (error) {
      console.error('Error deleting paint:', error);
      this.showMessage(`Error: ${error.message}`, 'error');
    }
  },

  showMessage(message, type) {
    flashMessage('paints-message', message, type);
  }
};

window.AdminPaints = AdminPaints;
export default AdminPaints;
