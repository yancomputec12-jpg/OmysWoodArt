// Editor de tamaños dentro del formulario de productos (Admin → Productos).
// Cada tamaño tiene: nombre (ej. "Para 4 personas"), precio y medidas (opcionales).
// Se guarda en la tabla "product_sizes" después de guardar el producto.
import supabase from '../supabase-client.js';
import { h } from '../dom.js';

const num = (value) => {
  const n = parseFloat(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const SizesEditor = {
  originalIds: [],   // tamaños que tenía el producto al abrir el formulario
  available: true,   // false si la tabla product_sizes aún no existe en Supabase
  bound: false,

  list() {
    return document.getElementById('product-sizes-list');
  },

  bind() {
    if (this.bound) return;
    this.bound = true;
    document.getElementById('add-size-btn')?.addEventListener('click', () => {
      const row = this.row({});
      this.list().append(row);
      row.querySelector('.size-label-input')?.focus();
    });
    this.list()?.addEventListener('click', (e) => {
      const btn = e.target.closest('.size-remove-btn');
      if (btn) btn.closest('.size-row')?.remove();
    });
  },

  // Activa o desactiva la sección según exista la tabla en Supabase
  setAvailable(available) {
    this.available = available;
    const fieldset = document.getElementById('product-sizes-fieldset');
    if (!fieldset) return;
    fieldset.querySelector('.sizes-missing')?.remove();
    fieldset.querySelectorAll('button, input').forEach(el => { el.disabled = !available; });
    if (!available) {
      fieldset.append(h('p', { className: 'form-message form-message-error sizes-missing' },
        'Para usar tamaños, primero ejecuta en Supabase (SQL Editor) el código que se te indicó para crear la tabla product_sizes.'));
    }
  },

  field(className, label, props) {
    return h('label', { className: `size-field ${className}` },
      h('span', {}, label),
      h('input', props)
    );
  },

  row(size) {
    const val = (v) => (v === null || v === undefined ? '' : String(Number(v)));
    return h('div', { className: 'size-row', dataset: { id: size.id ? String(size.id) : '' } },
      this.field('size-field-label', 'Nombre del tamaño *', {
        type: 'text', className: 'size-label-input', value: size.label || '', maxLength: 60, placeholder: 'Ej: Para 4 personas'
      }),
      this.field('size-field-price', 'Precio ($) *', {
        type: 'number', className: 'size-price-input', value: size.price !== undefined ? Number(size.price).toFixed(2) : '', min: '0', step: '0.01', placeholder: '0.00'
      }),
      this.field('', 'Largo (cm)', { type: 'number', className: 'size-length-input', value: val(size.length_cm), min: '0', step: '0.1' }),
      this.field('', 'Ancho (cm)', { type: 'number', className: 'size-width-input', value: val(size.width_cm), min: '0', step: '0.1' }),
      this.field('', 'Alto (cm)', { type: 'number', className: 'size-height-input', value: val(size.height_cm), min: '0', step: '0.1' }),
      this.field('', 'Peso (kg)', { type: 'number', className: 'size-weight-input', value: val(size.weight_kg), min: '0', step: '0.1' }),
      h('button', { type: 'button', className: 'btn-icon btn-delete size-remove-btn', 'aria-label': 'Quitar tamaño', title: 'Quitar tamaño' }, '🗑️')
    );
  },

  // Llena el editor con los tamaños del producto (o vacío para uno nuevo)
  reset(sizes = []) {
    this.bind();
    const sorted = [...sizes].sort((a, b) => (a.sort_order - b.sort_order) || (a.id - b.id));
    this.originalIds = sorted.map(s => s.id);
    this.list()?.replaceChildren(...sorted.map(s => this.row(s)));
  },

  // Lee las filas del formulario. Devuelve { sizes } o { error }
  read() {
    const rows = [...(this.list()?.querySelectorAll('.size-row') || [])];
    const sizes = [];
    for (const [i, row] of rows.entries()) {
      const label = row.querySelector('.size-label-input').value.trim();
      const price = num(row.querySelector('.size-price-input').value);
      const empty = !label && price === null;
      if (empty) continue; // fila vacía: se ignora
      if (!label) return { error: `Escribe el nombre del tamaño #${i + 1}` };
      if (price === null) return { error: `Escribe el precio del tamaño "${label}"` };
      sizes.push({
        id: row.dataset.id ? Number(row.dataset.id) : null,
        label,
        price: Math.round(price * 100) / 100,
        length_cm: num(row.querySelector('.size-length-input').value),
        width_cm: num(row.querySelector('.size-width-input').value),
        height_cm: num(row.querySelector('.size-height-input').value),
        weight_kg: num(row.querySelector('.size-weight-input').value),
        sort_order: i + 1,
        active: true
      });
    }
    return { sizes };
  },

  // Guarda los tamaños del producto: borra los quitados, actualiza los existentes y crea los nuevos
  async save(productId, sizes) {
    if (!this.available) return;
    const keptIds = sizes.filter(s => s.id).map(s => s.id);
    const removed = this.originalIds.filter(id => !keptIds.includes(id));

    if (removed.length) {
      const { error } = await supabase.from('product_sizes').delete().in('id', removed);
      if (error) throw error;
    }
    for (const size of sizes) {
      const { id, ...data } = size;
      const query = id
        ? supabase.from('product_sizes').update(data).eq('id', id)
        : supabase.from('product_sizes').insert({ ...data, product_id: productId });
      const { error } = await query;
      if (error) throw error;
    }
  },

  // Copia los tamaños de un producto a otro (al duplicar)
  async copy(sizes, newProductId) {
    if (!this.available || !sizes?.length) return;
    const rows = sizes.map(({ id, product_id, created_at, ...rest }) => ({ ...rest, product_id: newProductId }));
    const { error } = await supabase.from('product_sizes').insert(rows);
    if (error) throw error;
  }
};

export default SizesEditor;
