// Admin → Reseñas: crear, editar, ocultar y borrar testimonios, con foto opcional.
// La foto se sube a Storage (bucket "site-assets", carpeta testimonials/) y su
// dirección pública se guarda en la columna "storage_path" de la tabla testimonials.
import supabase from '../supabase-client.js';
import { h } from '../dom.js';
import { compressImage, baseName, adminSrc, flashMessage } from './image-utils.js';

const BUCKET = 'site-assets';

const AdminTestimonials = {
  items: [],
  initialized: false,
  editingId: null,
  rating: 5,
  photoUrl: '',     // foto actual guardada
  newPhoto: null,   // { file, preview } elegida y aún no subida

  async init() {
    if (!this.initialized) {
      this.bindEvents();
      this.initialized = true;
    }
    await this.load();
  },

  $(id) {
    return document.getElementById(id);
  },

  bindEvents() {
    this.$('add-testimonial-btn')?.addEventListener('click', () => this.openForm());
    this.$('testimonial-form')?.addEventListener('submit', (e) => this.handleSubmit(e));
    this.$('testimonial-cancel-btn')?.addEventListener('click', () => this.closeForm());

    const modal = this.$('testimonial-modal');
    modal?.querySelector('.modal-close')?.addEventListener('click', () => this.closeForm());
    modal?.addEventListener('click', (e) => { if (e.target === modal) this.closeForm(); });

    this.$('testimonial-rating')?.addEventListener('click', (e) => {
      const star = e.target.closest('button[data-value]');
      if (star) this.setRating(Number(star.dataset.value));
    });

    this.$('testimonial-photo')?.addEventListener('change', (e) => this.handlePhotoSelect(e));
    this.$('testimonial-photo-remove')?.addEventListener('click', () => {
      this.clearNewPhoto();
      this.photoUrl = '';
      this.renderPhotoPreview();
    });

    // Delegación en la lista
    this.$('testimonials-list')?.addEventListener('click', (e) => {
      const card = e.target.closest('.testimonial-admin-card');
      const btn = e.target.closest('[data-action]');
      if (!card || !btn) return;
      if (btn.dataset.action === 'edit') this.openForm(card.dataset.id);
      if (btn.dataset.action === 'delete') this.remove(card.dataset.id);
    });
    this.$('testimonials-list')?.addEventListener('change', (e) => {
      if (e.target.matches('.testimonial-active-toggle')) {
        this.toggleActive(e.target.closest('.testimonial-admin-card').dataset.id, e.target);
      }
    });
  },

  async load() {
    try {
      const { data, error } = await supabase
        .from('testimonials')
        .select('id, name, text, project, rating, storage_path, active, sort_order')
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true });
      if (error) throw error;
      // Las ocultas (incluye las que mandan los visitantes, pendientes de aprobar) van primero
      this.items = (data || []).sort((a, b) => Number(a.active) - Number(b.active));
      this.render();
    } catch (error) {
      console.error('Error loading testimonials:', error);
      this.showMessage('Error al cargar reseñas', 'error');
    }
  },

  find(id) {
    return this.items.find(t => String(t.id) === String(id));
  },

  stars(n) {
    const value = Math.max(1, Math.min(5, parseInt(n) || 5));
    return '★'.repeat(value) + '☆'.repeat(5 - value);
  },

  render() {
    const list = this.$('testimonials-list');
    const empty = this.$('testimonials-admin-empty');
    if (!list) return;
    if (empty) empty.style.display = this.items.length ? 'none' : 'block';

    list.replaceChildren(...this.items.map(t => {
      const media = t.storage_path
        ? h('img', { src: adminSrc(t.storage_path), alt: `Foto de ${t.name}`, className: 'testimonial-admin-photo' })
        : h('div', { className: 'testimonial-admin-photo is-empty' }, (t.name || '?').trim().charAt(0).toUpperCase());

      return h('div', { className: `testimonial-admin-card${t.active ? '' : ' is-hidden'}`, dataset: { id: String(t.id) } },
        media,
        h('div', { className: 'testimonial-admin-body' },
          !t.active && h('span', { className: 'testimonial-admin-badge' },
            '⏳ Pendiente de aprobar — activa "Visible" para publicarla'),
          h('div', { className: 'testimonial-admin-stars', 'aria-label': `${t.rating} de 5 estrellas` }, this.stars(t.rating)),
          h('p', { className: 'testimonial-admin-text' }, `“${t.text}”`),
          h('p', { className: 'testimonial-admin-name' }, t.name),
          t.project && h('p', { className: 'testimonial-admin-project' }, t.project),
          h('div', { className: 'testimonial-admin-actions' },
            h('label', { className: 'testimonial-admin-visible' },
              h('span', { className: 'toggle-switch' },
                h('input', { type: 'checkbox', className: 'testimonial-active-toggle', checked: !!t.active, 'aria-label': 'Visible en la página' }),
                h('span', { className: 'toggle-slider' })
              ),
              h('span', {}, 'Visible')
            ),
            h('button', { type: 'button', className: 'btn-icon', dataset: { action: 'edit' }, 'aria-label': 'Editar', title: 'Editar' }, '✏️'),
            h('button', { type: 'button', className: 'btn-icon btn-delete', dataset: { action: 'delete' }, 'aria-label': 'Borrar', title: 'Borrar' }, '🗑️')
          )
        )
      );
    }));
  },

  // ---------- Formulario ----------
  openForm(id = null) {
    const t = id ? this.find(id) : null;
    this.editingId = t ? t.id : null;
    this.clearNewPhoto();
    this.photoUrl = t?.storage_path || '';

    this.$('testimonial-modal-title').textContent = t ? 'Editar reseña' : 'Nueva reseña';
    this.$('testimonial-form').reset();
    this.hideFormMessage();
    this.$('testimonial-name').value = t?.name || '';
    this.$('testimonial-project').value = t?.project || '';
    this.$('testimonial-text').value = t?.text || '';
    this.$('testimonial-sort-order').value = t?.sort_order ?? 0;
    this.$('testimonial-active').checked = t ? !!t.active : true;
    this.setRating(t?.rating || 5);
    this.renderPhotoPreview();

    this.$('testimonial-modal').showModal();
  },

  closeForm() {
    this.$('testimonial-modal')?.close();
    this.clearNewPhoto();
    this.editingId = null;
  },

  setRating(value) {
    this.rating = Math.max(1, Math.min(5, value));
    this.$('testimonial-rating')?.querySelectorAll('button').forEach(b => {
      const on = Number(b.dataset.value) <= this.rating;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', Number(b.dataset.value) === this.rating ? 'true' : 'false');
    });
  },

  async handlePhotoSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const compressed = await compressImage(file, { maxWidth: 1200, maxHeight: 1200, quality: 0.82 });
    this.clearNewPhoto();
    this.newPhoto = { file: compressed, preview: URL.createObjectURL(compressed) };
    this.renderPhotoPreview();
  },

  clearNewPhoto() {
    if (this.newPhoto) URL.revokeObjectURL(this.newPhoto.preview);
    this.newPhoto = null;
  },

  renderPhotoPreview() {
    const box = this.$('testimonial-photo-preview');
    const removeBtn = this.$('testimonial-photo-remove');
    if (!box) return;
    const src = this.newPhoto?.preview || (this.photoUrl ? adminSrc(this.photoUrl) : '');
    box.replaceChildren(src
      ? h('img', { src, alt: 'Vista previa de la foto' })
      : h('span', { className: 'testimonial-photo-empty' }, 'Sin foto'));
    if (removeBtn) removeBtn.hidden = !src;
  },

  async uploadPhoto(file, name) {
    const ext = file.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() || 'jpg');
    const path = `testimonials/${Date.now()}-${baseName(name)}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new Error(`No se pudo subir la foto: ${error.message}`);
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  },

  async handleSubmit(e) {
    e.preventDefault();
    const name = this.$('testimonial-name').value.trim();
    const text = this.$('testimonial-text').value.trim();
    if (!name) return this.showFormMessage('Escribe el nombre del cliente', 'error');
    if (!text) return this.showFormMessage('Escribe lo que dijo el cliente', 'error');

    const submitBtn = this.$('testimonial-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';

    try {
      let photo = this.photoUrl;
      if (this.newPhoto) photo = await this.uploadPhoto(this.newPhoto.file, name);

      const row = {
        name,
        text,
        project: this.$('testimonial-project').value.trim(),
        rating: this.rating,
        storage_path: photo || '',
        sort_order: Math.max(0, parseInt(this.$('testimonial-sort-order').value) || 0),
        active: this.$('testimonial-active').checked
      };

      const query = this.editingId
        ? supabase.from('testimonials').update(row).eq('id', this.editingId)
        : supabase.from('testimonials').insert(row);
      const { error } = await query;
      if (error) throw error;

      this.showMessage(this.editingId ? 'Reseña actualizada' : 'Reseña creada', 'success');
      this.closeForm();
      await this.load();
    } catch (error) {
      console.error('Error saving testimonial:', error);
      this.showFormMessage(`Error: ${error.message}`, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Guardar';
    }
  },

  async toggleActive(id, input) {
    const t = this.find(id);
    if (!t) return;
    const active = input.checked;
    try {
      const { error } = await supabase.from('testimonials').update({ active }).eq('id', t.id);
      if (error) throw error;
      t.active = active;
      input.closest('.testimonial-admin-card')?.classList.toggle('is-hidden', !active);
      this.showMessage(active ? 'Reseña visible en la página' : 'Reseña oculta', 'success');
    } catch (error) {
      input.checked = !active;
      this.showMessage(`Error: ${error.message}`, 'error');
    }
  },

  async remove(id) {
    const t = this.find(id);
    if (!t || !confirm(`¿Borrar la reseña de ${t.name}? Esta acción no se puede deshacer.`)) return;
    try {
      const { error } = await supabase.from('testimonials').delete().eq('id', t.id);
      if (error) throw error;
      this.items = this.items.filter(x => x !== t);
      this.render();
      this.showMessage('Reseña borrada', 'success');
    } catch (error) {
      this.showMessage(`Error: ${error.message}`, 'error');
    }
  },

  showMessage(message, type) {
    flashMessage('testimonials-message', message, type);
  },

  showFormMessage(message, type) {
    const el = this.$('testimonial-form-message');
    if (!el) return;
    el.textContent = message;
    el.className = `form-message form-message-${type}`;
    el.style.display = 'block';
  },

  hideFormMessage() {
    const el = this.$('testimonial-form-message');
    if (el) el.style.display = 'none';
  }
};

window.AdminTestimonials = AdminTestimonials;
export default AdminTestimonials;
