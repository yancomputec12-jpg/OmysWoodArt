// Editor de tamaños dentro del formulario de productos (Admin → Productos).
// Cada tamaño tiene: foto (opcional), nombre (ej. "Para 4 personas"), precio y medidas (opcionales).
// Se guarda en la tabla "product_sizes" después de guardar el producto.
import supabase from '../supabase-client.js';
import { h } from '../dom.js';
import { compressImage, baseName, adminSrc } from './image-utils.js';
import { cmToFtIn, ftInToCm, kgToLb, lbToKg } from '../units.js';

const PHOTO_BUCKET = 'product-images';

const num = (value) => {
  const n = parseFloat(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const SizesEditor = {
  originalIds: [],        // tamaños que tenía el producto al abrir el formulario
  available: true,        // false si la tabla product_sizes aún no existe en Supabase
  photosAvailable: true,  // false si la columna product_sizes.image_url aún no existe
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
      const row = e.target.closest('.size-row');
      if (!row) return;
      if (e.target.closest('.size-remove-btn')) {
        if (row._preview) URL.revokeObjectURL(row._preview);
        row.remove();
      }
      if (e.target.closest('.size-photo-remove')) {
        e.preventDefault();
        if (row._preview) URL.revokeObjectURL(row._preview);
        row._file = null;
        row._preview = null;
        row.dataset.imageUrl = '';
        this.paintPhoto(row);
      }
    });
    // Foto elegida: se muestra ya, y se sube al guardar el producto
    this.list()?.addEventListener('change', async (e) => {
      if (!e.target.matches('.size-photo-input')) return;
      const row = e.target.closest('.size-row');
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!row || !file || !file.type.startsWith('image/')) return;
      if (row._preview) URL.revokeObjectURL(row._preview);
      row._file = await compressImage(file, { maxWidth: 1000, maxHeight: 1000, quality: 0.82 });
      row._preview = URL.createObjectURL(row._file);
      this.paintPhoto(row);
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

  // Medida en pies + pulgadas (se guarda en cm)
  ftInField(label, cls, cm) {
    const has = Number(cm) > 0;
    const { ft, inch } = cmToFtIn(cm);
    return h('div', { className: 'size-field' },
      h('span', {}, label),
      h('div', { className: 'ftin-inputs' },
        h('input', { type: 'number', className: `${cls}-ft`, value: has ? String(ft) : '', min: '0', step: '1', placeholder: '0', 'aria-label': `${label} en pies` }),
        h('span', {}, 'pies'),
        h('input', { type: 'number', className: `${cls}-in`, value: has ? String(inch) : '', min: '0', max: '11.5', step: '0.5', placeholder: '0', 'aria-label': `${label} en pulgadas` }),
        h('span', {}, 'pulg')
      )
    );
  },

  // Casilla de foto del tamaño: foto (tocar = cambiar, ✕ = quitar) o "📷 Foto"
  paintPhoto(row) {
    const box = row.querySelector('.size-photo');
    if (!box) return;
    const src = row._preview || (row.dataset.imageUrl ? adminSrc(row.dataset.imageUrl) : '');
    const input = h('input', { type: 'file', className: 'size-photo-input', accept: 'image/*', hidden: true, disabled: !this.photosAvailable });
    box.replaceChildren(
      h('label', { className: `size-photo-pick${src ? ' has-photo' : ''}`, title: src ? 'Toca para cambiar la foto' : 'Subir foto de esta medida' },
        src ? h('img', { src, alt: 'Foto de la medida' }) : [h('span', {}, '📷'), h('small', {}, 'Foto')],
        input
      ),
      src && h('button', { type: 'button', className: 'size-photo-remove', 'aria-label': 'Quitar foto', title: 'Quitar foto' }, '✕')
    );
  },

  row(size) {
    const row = h('div', { className: 'size-row', dataset: { id: size.id ? String(size.id) : '', imageUrl: size.image_url || '' } },
      h('div', { className: 'size-photo' }),
      this.field('size-field-label', 'Nombre de la medida *', {
        type: 'text', className: 'size-label-input', value: size.label || '', maxLength: 60, placeholder: 'Ej: Para 4 personas'
      }),
      this.field('size-field-price', 'Precio ($) *', {
        type: 'number', className: 'size-price-input', value: size.price !== undefined ? Number(size.price).toFixed(2) : '', min: '0', step: '0.01', placeholder: '0.00'
      }),
      this.ftInField('Largo', 'size-length', size.length_cm),
      this.ftInField('Ancho', 'size-width', size.width_cm),
      this.ftInField('Alto', 'size-height', size.height_cm),
      this.field('', 'Peso (libras)', { type: 'number', className: 'size-weight-input', value: kgToLb(size.weight_kg) || '', min: '0', step: '1' }),
      h('button', { type: 'button', className: 'btn-icon btn-delete size-remove-btn', 'aria-label': 'Quitar medida', title: 'Quitar medida' }, '🗑️')
    );
    this.paintPhoto(row);
    return row;
  },

  // Llena el editor con los tamaños del producto (o vacío para uno nuevo)
  reset(sizes = []) {
    this.bind();
    this.list()?.querySelectorAll('.size-row').forEach(r => { if (r._preview) URL.revokeObjectURL(r._preview); });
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
      if (!label && price === null && !row._file) continue; // fila vacía: se ignora
      if (!label) return { error: `Escribe el nombre de la medida #${i + 1}` };
      if (price === null) return { error: `Escribe el precio de la medida "${label}"` };
      sizes.push({
        id: row.dataset.id ? Number(row.dataset.id) : null,
        label,
        price: Math.round(price * 100) / 100,
        // Pies + pulgadas y libras → cm y kg (como se guardan en la base de datos)
        length_cm: ftInToCm(row.querySelector('.size-length-ft').value, row.querySelector('.size-length-in').value),
        width_cm: ftInToCm(row.querySelector('.size-width-ft').value, row.querySelector('.size-width-in').value),
        height_cm: ftInToCm(row.querySelector('.size-height-ft').value, row.querySelector('.size-height-in').value),
        weight_kg: lbToKg(row.querySelector('.size-weight-input').value),
        sort_order: i + 1,
        active: true,
        image_url: row.dataset.imageUrl || '',
        _file: row._file || null
      });
    }
    return { sizes };
  },

  async uploadPhoto(file, label) {
    const ext = file.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() || 'jpg');
    const path = `sizes/${Date.now()}-${baseName(label)}.${ext}`;
    const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new Error(`No se pudo subir la foto de "${label}": ${error.message}`);
    return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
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
      const { id, _file, ...data } = size;
      if (_file && this.photosAvailable) data.image_url = await this.uploadPhoto(_file, data.label);
      if (!this.photosAvailable) delete data.image_url;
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
