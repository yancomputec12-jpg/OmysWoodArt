import supabase from '../supabase-client.js';
import { compressImage, flashMessage } from './image-utils.js';

const BRAND_ITEMS = [
  { key: 'hero_banner', label: 'Banner Principal (Hero)', fallback: '../assets/hero-banner.jpg' },
  { key: 'logo_seal', label: 'Sello / Logo Pequeño', fallback: '../assets/logo-sello.png' },
  { key: 'logo_full', label: 'Logo Completo', fallback: '../assets/logo-full.jpg' }
];

const AdminBrand = {
  pendingFiles: {},         // key -> File elegido y aún no guardado
  pendingResets: new Set(), // keys a restaurar a la imagen por defecto
  initialized: false,

  async init() {
    if (!this.initialized) {
      this.bindEvents();
      this.initialized = true;
    }
    await this.loadBrandContent();
  },

  bindEvents() {
    BRAND_ITEMS.forEach(item => {
      document.getElementById(`brand-${item.key}`)
        ?.addEventListener('change', (e) => this.handleImageSelect(e, item.key));
      document.getElementById(`brand-reset-${item.key}`)
        ?.addEventListener('click', () => this.resetToDefault(item.key));
    });
    document.getElementById('brand-save-btn')?.addEventListener('click', () => this.saveAll());
  },

  getItem(key) {
    return BRAND_ITEMS.find(i => i.key === key);
  },

  async loadBrandContent() {
    try {
      const { data, error } = await supabase
        .from('site_content')
        .select('key, value')
        .in('key', BRAND_ITEMS.map(i => i.key));
      if (error) throw error;

      const contentMap = Object.fromEntries((data || []).map(row => [row.key, row.value]));
      BRAND_ITEMS.forEach(item => {
        const url = typeof contentMap[item.key] === 'string' ? contentMap[item.key] : '';
        this.updatePreview(item.key, url || item.fallback);
      });
    } catch (error) {
      console.error('Error loading brand content:', error);
      this.showMessage('Error al cargar contenido de marca', 'error');
    }
  },

  updatePreview(key, url) {
    const preview = document.getElementById(`preview-${key}`);
    if (!preview) return;
    const item = this.getItem(key);
    const image = document.createElement('img');
    image.alt = item?.label || '';
    image.src = url;
    image.addEventListener('error', () => { image.src = item?.fallback || '../assets/hero-banner.jpg'; }, { once: true });
    preview.replaceChildren(image);
  },

  handleImageSelect(e, key) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;

    this.pendingFiles[key] = file;
    this.pendingResets.delete(key);
    this.updatePreview(key, URL.createObjectURL(file));
    this.showMessage(`Imagen seleccionada para ${this.getItem(key)?.label}. Pulsa "Guardar Cambios".`, 'success');
  },

  async saveAll() {
    const saveBtn = document.getElementById('brand-save-btn');
    const keysToUpload = Object.keys(this.pendingFiles);

    if (!keysToUpload.length && !this.pendingResets.size) {
      this.showMessage('No hay cambios para guardar', 'error');
      return;
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Guardando...';

    try {
      const rows = [];
      for (const key of keysToUpload) {
        const file = await compressImage(this.pendingFiles[key], { maxWidth: 1920, maxHeight: 1080, quality: 0.85 });
        const ext = file.type === 'image/webp' ? 'webp' : 'png';
        const filePath = `brand/${key}-${Date.now()}.${ext}`;

        const { error } = await supabase.storage
          .from('site-assets')
          .upload(filePath, file, { contentType: file.type, upsert: true });
        if (error) throw error;

        const { data } = supabase.storage.from('site-assets').getPublicUrl(filePath);
        rows.push({ key, value: data.publicUrl, active: true, updated_at: new Date().toISOString() });
      }

      if (rows.length) {
        const { error } = await supabase.from('site_content').upsert(rows, { onConflict: 'key' });
        if (error) throw error;
      }

      if (this.pendingResets.size) {
        const { error } = await supabase.from('site_content').delete().in('key', [...this.pendingResets]);
        if (error) throw error;
      }

      this.pendingFiles = {};
      this.pendingResets.clear();
      BRAND_ITEMS.forEach(item => {
        const input = document.getElementById(`brand-${item.key}`);
        if (input) input.value = '';
      });
      this.showMessage('Imágenes de marca actualizadas correctamente', 'success');
    } catch (error) {
      console.error('Error saving brand:', error);
      this.showMessage(`Error: ${error.message}`, 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Guardar Cambios';
    }
  },

  // Restaurar se aplica al pulsar "Guardar Cambios"
  resetToDefault(key) {
    const item = this.getItem(key);
    this.updatePreview(key, item.fallback);
    const input = document.getElementById(`brand-${key}`);
    if (input) input.value = '';
    delete this.pendingFiles[key];
    this.pendingResets.add(key);
    this.showMessage(`Se restaurará la imagen por defecto de ${item.label} al guardar`, 'success');
  },

  showMessage(message, type) {
    flashMessage('brand-message', message, type);
  }
};

window.AdminBrand = AdminBrand;
export default AdminBrand;
