// Admin → Productos → "Pinturas": añadir y editar pinturas con FOTO (lata, marca o muestra),
// nombre y precio extra; ocultar/mostrar, ordenar y borrar (tabla "paints").
// Los cambios se guardan solos al salir de cada campo (o al pulsar Enter).
import supabase, { formatMoney } from '../supabase-client.js';
import { h } from '../dom.js';
import { flashMessage, compressImage, baseName } from './image-utils.js';

const PHOTO_BUCKET = 'site-assets';
const round2 = (n) => Math.round(n * 100) / 100;

const AdminPaints = {
  paints: [],
  initialized: false,
  photosAvailable: true,   // false si la columna image_url aún no existe en Supabase
  newPhoto: null,          // { file, preview } elegida en "Añadir una pintura nueva"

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
    this.$('paint-new-photo')?.addEventListener('change', (e) => this.pickNewPhoto(e.target));

    const list = this.$('paints-list');
    list?.addEventListener('change', (e) => {
      const row = e.target.closest('.paint-row');
      const paint = row && this.find(row.dataset.id);
      if (!paint) return;
      if (e.target.matches('.paint-photo-input')) this.uploadPhoto(paint, e.target);
      if (e.target.matches('.paint-name-input')) this.saveName(paint, e.target);
      if (e.target.matches('.paint-price-input')) this.savePrice(paint, e.target);
      if (e.target.matches('.paint-order-input')) this.saveOrder(paint, e.target);
      if (e.target.matches('.paint-active-toggle')) this.saveActive(paint, e.target, row);
    });
    list?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input[type="text"], input[type="number"]')) {
        e.preventDefault();
        e.target.blur();
      }
    });
    list?.addEventListener('click', (e) => {
      const row = e.target.closest('.paint-row');
      if (!row) return;
      if (e.target.closest('.paint-delete-btn')) this.remove(this.find(row.dataset.id));
      if (e.target.closest('.paint-photo-remove')) this.removePhoto(this.find(row.dataset.id));
    });
  },

  async load() {
    const query = (fields) => supabase.from('paints').select(fields)
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });
    try {
      let result = await query('id, name, extra_price, active, sort_order, image_url');
      this.photosAvailable = !(result.error && /image_url/.test(result.error.message || ''));
      if (!this.photosAvailable) result = await query('id, name, extra_price, active, sort_order');
      if (result.error) throw result.error;
      this.paints = (result.data || []).map(p => ({ ...p, extra_price: Number(p.extra_price) || 0 }));
      this.render();
      if (!this.photosAvailable) {
        this.showMessage('Para subir fotos, primero ejecuta en Supabase el código que crea la columna image_url.', 'error');
      }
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

    list.replaceChildren(...this.paints.map(p =>
      h('div', { className: `paint-row${p.active ? '' : ' is-hidden'}`, dataset: { id: String(p.id) } },
        this.photoControl(p),
        h('div', { className: 'paint-row-main' },
          h('input', { type: 'text', className: 'paint-name-input', value: p.name, maxLength: 50, 'aria-label': 'Nombre de la pintura' }),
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
      )
    ));
  },

  // Foto de la pintura: miniatura (tocar = cambiar, ✕ = quitar) o casilla "📷 Foto" para subirla
  photoControl(p) {
    const input = h('input', { type: 'file', className: 'paint-photo-input', accept: 'image/*', hidden: true, disabled: !this.photosAvailable });
    if (p.image_url) {
      return h('div', { className: 'paint-photo' },
        h('label', { className: 'paint-photo-thumb', title: 'Toca para cambiar la foto' },
          h('img', { src: p.image_url, alt: `Foto de ${p.name}` }),
          input
        ),
        h('button', { type: 'button', className: 'paint-photo-remove', 'aria-label': `Quitar foto de ${p.name}`, title: 'Quitar foto' }, '✕')
      );
    }
    return h('label', { className: 'paint-photo-add', title: 'Subir foto de la pintura o la marca' },
      h('span', {}, '📷'), h('small', {}, 'Foto'), input);
  },

  // Comprime y sube una foto a Storage. Devuelve su dirección pública.
  async uploadFile(file, name) {
    const compressed = await compressImage(file, { maxWidth: 800, maxHeight: 800, quality: 0.82 });
    const ext = compressed.type === 'image/webp' ? 'webp' : (compressed.name.split('.').pop() || 'jpg');
    const path = `paints/${Date.now()}-${baseName(name)}.${ext}`;
    const { error } = await supabase.storage.from(PHOTO_BUCKET)
      .upload(path, compressed, { contentType: compressed.type, upsert: false });
    if (error) throw error;
    return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
  },

  async uploadPhoto(paint, input) {
    const file = input.files?.[0];
    input.value = '';
    if (!paint || !file || !file.type.startsWith('image/')) return;

    this.showMessage(`Subiendo foto de "${paint.name}"...`, 'success');
    try {
      const url = await this.uploadFile(file, paint.name);
      const ok = await this.save(paint, { image_url: url }, () => {}, `Foto de "${paint.name}" guardada`);
      if (ok) this.render();
    } catch (error) {
      console.error('Error uploading paint photo:', error);
      this.showMessage(`No se pudo subir la foto: ${error.message}`, 'error');
    }
  },

  async removePhoto(paint) {
    if (!paint || !confirm(`¿Quitar la foto de "${paint.name}"?`)) return;
    const ok = await this.save(paint, { image_url: '' }, () => {}, `Foto de "${paint.name}" quitada`);
    if (ok) this.render();
  },

  // Foto elegida para una pintura nueva (se sube al pulsar "+ Añadir")
  pickNewPhoto(input) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    if (this.newPhoto) URL.revokeObjectURL(this.newPhoto.preview);
    this.newPhoto = { file, preview: URL.createObjectURL(file) };
    this.renderNewPhoto();
  },

  renderNewPhoto() {
    const box = this.$('paint-new-photo-preview');
    if (!box) return;
    if (this.newPhoto) {
      box.className = 'paint-new-photo-img';
      box.replaceChildren(h('img', { src: this.newPhoto.preview, alt: 'Foto de la pintura nueva' }));
    } else {
      box.className = 'paint-new-photo-empty';
      box.replaceChildren('📷', h('small', {}, 'Foto'));
    }
  },

  async create() {
    const nameInput = this.$('paint-new-name');
    const name = nameInput.value.trim();
    const price = round2(Math.max(0, parseFloat(this.$('paint-new-price').value) || 0));

    if (!name) return this.showMessage('Escribe el nombre de la pintura', 'error');
    if (this.paints.some(p => p.name.toLowerCase() === name.toLowerCase())) {
      return this.showMessage(`Ya existe la pintura "${name}"`, 'error');
    }

    const btn = this.$('paint-add-btn');
    btn.disabled = true;
    try {
      const row = { name, extra_price: price, active: true, sort_order: this.paints.reduce((max, p) => Math.max(max, p.sort_order || 0), 0) + 1 };
      if (this.newPhoto && this.photosAvailable) row.image_url = await this.uploadFile(this.newPhoto.file, name);

      const { data, error } = await supabase.from('paints')
        .insert(row)
        .select(this.photosAvailable ? 'id, name, extra_price, active, sort_order, image_url' : 'id, name, extra_price, active, sort_order')
        .single();
      if (error) throw error;

      this.paints.push({ ...data, extra_price: Number(data.extra_price) || 0 });
      this.render();
      nameInput.value = '';
      this.$('paint-new-price').value = '0';
      if (this.newPhoto) URL.revokeObjectURL(this.newPhoto.preview);
      this.newPhoto = null;
      this.renderNewPhoto();
      this.showMessage(`Pintura "${name}" añadida`, 'success');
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
      active ? `"${paint.name}" se muestra en la página` : `"${paint.name}" oculta en la página`);
    if (ok) row.classList.toggle('is-hidden', !active);
  },

  async remove(paint) {
    if (!paint) return;
    if (!confirm(`¿Borrar la pintura "${paint.name}"?\n\nSi solo quieres dejar de ofrecerla por un tiempo, mejor desactiva "Visible".\nLos pedidos anteriores conservan el nombre de la pintura.`)) return;
    try {
      const { error } = await supabase.from('paints').delete().eq('id', paint.id);
      if (error) throw error;
      this.paints = this.paints.filter(p => p !== paint);
      this.render();
      this.showMessage(`Pintura "${paint.name}" borrada`, 'success');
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
