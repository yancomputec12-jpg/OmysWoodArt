import supabase, { formatMoney } from '../supabase-client.js';
import { h, fillSelect } from '../dom.js';
import { compressImage, baseName, slugify, adminSrc, flashMessage } from './image-utils.js';
import AdminCategories from './categories.js';
import AdminPaints from './paints.js';
import SizesEditor from './product-sizes.js';
import { cmToFtIn, ftInToCm, kgToLb, lbToKg } from '../units.js';

const AdminProducts = {
  products: [],
  categories: [],
  currentProductId: null,
  isEditing: false,
  initialized: false,
  existingImages: [], // [{ url, removed }]
  newImages: [],      // [{ file, preview }]

  async init() {
    if (!this.initialized) {
      this.bindEvents();
      this.initialized = true;
    }
    await this.loadCategories();
    await this.loadProducts();
  },

  async loadCategories() {
    try {
      // Todas las categorías (también las ocultas, marcadas como tal)
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, active')
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true });
      if (error) throw error;
      this.categories = data || [];
      const label = (c) => (c.active ? c.name : `${c.name} (oculta)`);
      document.querySelectorAll('.product-category-select').forEach(select =>
        fillSelect(select, this.categories, { placeholder: 'Selecciona categoría', label }));
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  },

  bindEvents() {
    const on = (id, event, fn) => document.getElementById(id)?.addEventListener(event, fn);
    on('add-product-btn', 'click', () => this.openProductModal());
    on('product-form', 'submit', (e) => this.handleProductSubmit(e));
    on('product-cancel-btn', 'click', () => this.closeProductModal());
    on('product-images', 'change', (e) => this.handleImageSelect(e));
    on('confirm-delete-btn', 'click', () => this.confirmDelete());
    on('product-new-category-btn', 'click', () => this.createCategoryFromForm());
    on('open-paints-btn', 'click', () => AdminPaints.open());
    // Si se crean/renombran/borran categorías, actualizar el selector
    document.addEventListener('categories-changed', () => this.loadCategories());
    on('cancel-delete-btn', 'click', () => this.closeDeleteModal());

    const modal = document.getElementById('product-modal');
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) this.closeProductModal();
    });
    modal?.querySelector('.modal-close')?.addEventListener('click', () => this.closeProductModal());

    // Delegación para las acciones de cada tarjeta
    document.getElementById('products-grid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      const card = e.target.closest('.product-card');
      if (!btn || !card) return;
      const id = card.dataset.productId;
      if (btn.dataset.action === 'edit') this.openProductModal(id);
      if (btn.dataset.action === 'duplicate') this.duplicateProduct(id);
      if (btn.dataset.action === 'delete') this.openDeleteModal(id);
    });
  },

  async loadProducts() {
    const base = 'id, name, price, description, images, active, sort_order, category_id, weight_kg, length_cm, width_cm, height_cm, categories:category_id (id, name)';
    const query = (fields) => supabase.from('products').select(fields)
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });
    const sizeCols = 'id, label, price, length_cm, width_cm, height_cm, weight_kg, active, sort_order';
    let sizes = `product_sizes ( ${sizeCols}, image_url )`;
    try {
      // Con tamaños y sus fotos; si falta la columna de fotos o la tabla en Supabase, sin ellas
      let result = await query(`${base}, is_new, is_popular, ${sizes}`);
      SizesEditor.photosAvailable = !(result.error && /image_url/.test(result.error.message || ''));
      if (!SizesEditor.photosAvailable) {
        sizes = `product_sizes ( ${sizeCols} )`;
        result = await query(`${base}, is_new, is_popular, ${sizes}`);
      }
      const sizesAvailable = !(result.error && /product_sizes/.test(result.error.message || ''));
      if (!sizesAvailable) result = await query(`${base}, is_new, is_popular`);
      SizesEditor.setAvailable(sizesAvailable);

      // Si la BD aún no tiene las columnas is_new / is_popular, carga sin ellas
      this.flagsAvailable = !this.isMissingFlagColumn(result.error);
      if (!this.flagsAvailable) result = await query(sizesAvailable ? `${base}, ${sizes}` : base);
      if (result.error) throw result.error;

      this.products = result.data || [];
      this.updateFlagsNotice();
      this.render();
    } catch (error) {
      console.error('Error loading products:', error);
      this.showMessage('Error al cargar productos', 'error');
    }
  },

  flagsAvailable: true,

  isMissingFlagColumn(error) {
    return !!error && /is_new|is_popular/.test(error.message || '');
  },

  // Aviso dentro del formulario cuando falta crear las columnas en Supabase
  updateFlagsNotice() {
    const fieldset = document.querySelector('.product-flags');
    if (!fieldset) return;
    let notice = fieldset.querySelector('.flags-missing');
    if (this.flagsAvailable) {
      notice?.remove();
      fieldset.querySelectorAll('input').forEach(i => { i.disabled = false; });
      return;
    }
    if (!notice) {
      notice = h('p', { className: 'form-message form-message-error flags-missing' },
        'Para usar "nuevo" y "popular", primero ejecuta en Supabase (SQL Editor) el código que se te indicó para crear las columnas is_new e is_popular.');
      fieldset.append(notice);
    }
    fieldset.querySelectorAll('input').forEach(i => { i.disabled = true; });
  },

  findProduct(id) {
    return this.products.find(p => String(p.id) === String(id));
  },

  render() {
    const grid = document.getElementById('products-grid');
    const empty = document.getElementById('products-empty');
    if (!grid) return;

    if (empty) empty.style.display = this.products.length ? 'none' : 'block';
    grid.replaceChildren(...this.products.map(p => this.renderProductCard(p)));
  },

  renderProductCard(product) {
    const image = h('img', { src: adminSrc(product.images?.[0]), alt: product.name || '' });
    image.addEventListener('error', () => { image.src = '../assets/hero-banner.jpg'; }, { once: true });

    return h('div', { className: 'product-card', dataset: { productId: String(product.id) } },
      h('div', { className: 'product-card-image' },
        image,
        h('span', { className: `product-status ${product.active ? 'status-active' : 'status-inactive'}` },
          product.active ? 'Activo' : 'Inactivo')
      ),
      h('div', { className: 'product-card-content' },
        h('h3', { className: 'product-card-name' }, product.name),
        h('p', { className: 'product-card-category' },
          [product.categories?.name || 'Sin categoría', product.is_new && 'Nuevo', product.is_popular && 'Popular']
            .filter(Boolean).join(' · ')),
        h('p', { className: 'product-card-price' }, this.priceText(product)),
        h('div', { className: 'product-card-actions' },
          h('button', { type: 'button', className: 'btn-icon btn-edit', dataset: { action: 'edit' }, 'aria-label': 'Editar' }, '✏️'),
          h('button', { type: 'button', className: 'btn-icon btn-duplicate', dataset: { action: 'duplicate' }, 'aria-label': 'Duplicar' }, '📋'),
          h('button', { type: 'button', className: 'btn-icon btn-delete', dataset: { action: 'delete' }, 'aria-label': 'Eliminar' }, '🗑️')
        )
      )
    );
  },

  // Escribe cm como pies + pulgadas en los campos "<base>-ft" y "<base>-in"
  setFtIn(base, cm) {
    const has = Number(cm) > 0;
    const { ft, inch } = cmToFtIn(cm);
    document.getElementById(`${base}-ft`).value = has ? ft : '';
    document.getElementById(`${base}-in`).value = has ? inch : '';
  },

  // Lee pies + pulgadas y devuelve cm (o null si están vacíos)
  readFtIn(base) {
    return ftInToCm(document.getElementById(`${base}-ft`).value, document.getElementById(`${base}-in`).value);
  },

  // "$1250.00" o, si tiene tamaños, "Desde $900.00 · 2 tamaños"
  priceText(product) {
    const sizes = (product.product_sizes || []).filter(s => s.active !== false);
    if (!sizes.length) return `$${formatMoney(product.price)}`;
    const min = Math.min(...sizes.map(s => Number(s.price) || 0));
    return `Desde $${formatMoney(min)} · ${sizes.length} ${sizes.length === 1 ? 'tamaño' : 'tamaños'}`;
  },

  openProductModal(productId = null) {
    const product = productId ? this.findProduct(productId) : null;
    this.isEditing = !!product;
    this.currentProductId = product ? product.id : null;
    this.newImages.forEach(img => URL.revokeObjectURL(img.preview));
    this.newImages = [];
    this.existingImages = (product?.images || []).map(url => ({ url, removed: false }));

    document.getElementById('product-modal-title').textContent = this.isEditing ? 'Editar Producto' : 'Nuevo Producto';
    document.getElementById('product-submit-btn').textContent = this.isEditing ? 'Guardar Cambios' : 'Crear Producto';
    document.getElementById('product-form').reset();
    this.hideFormMessage();

    if (product) {
      document.getElementById('product-name').value = product.name || '';
      document.getElementById('product-price').value = product.price ?? '';
      document.getElementById('product-description').value = product.description || '';
      document.getElementById('product-category').value = product.category_id ? String(product.category_id) : '';
      document.getElementById('product-sort-order').value = product.sort_order || 0;
      document.getElementById('product-active').checked = !!product.active;
      // En la BD están en cm y kg; aquí se muestran en pies, pulgadas y libras
      this.setFtIn('product-length', product.length_cm);
      this.setFtIn('product-width', product.width_cm);
      this.setFtIn('product-height', product.height_cm);
      document.getElementById('product-weight-lb').value = kgToLb(product.weight_kg) || '';
    }
    // Preguntas Sí / No (por defecto "No")
    this.setFlag('product-is-new', !!product?.is_new);
    this.setFlag('product-is-popular', !!product?.is_popular);

    // Tamaños del producto (vacío si es nuevo o no tiene)
    SizesEditor.reset(product?.product_sizes || []);
    SizesEditor.setAvailable(SizesEditor.available);

    this.renderImagePreviews();
    document.getElementById('product-modal').showModal();
  },

  // Botón "+ Nueva" junto al selector de categoría
  async createCategoryFromForm() {
    const name = prompt('Nombre de la nueva categoría (ej: Mesas, Repisas, Decoración):');
    if (name === null) return; // canceló
    const created = await AdminCategories.create(name, (msg, type) => this.showFormMessage(msg, type));
    if (!created) return;
    await this.loadCategories();
    const select = document.getElementById('product-category');
    if (select) select.value = String(created.id);
  },

  setFlag(name, value) {
    const input = document.querySelector(`input[name="${name}"][value="${value ? 'yes' : 'no'}"]`);
    if (input) input.checked = true;
  },

  getFlag(name) {
    return document.querySelector(`input[name="${name}"]:checked`)?.value === 'yes';
  },

  closeProductModal() {
    document.getElementById('product-modal')?.close();
    this.currentProductId = null;
    this.isEditing = false;
    this.newImages.forEach(img => URL.revokeObjectURL(img.preview));
    this.newImages = [];
    this.existingImages = [];
  },

  async handleImageSelect(e) {
    const files = Array.from(e.target.files || []).filter(f => f.type.startsWith('image/'));
    e.target.value = ''; // permite volver a elegir el mismo archivo
    for (const file of files) {
      const compressed = await compressImage(file);
      this.newImages.push({ file: compressed, preview: URL.createObjectURL(compressed) });
    }
    this.renderImagePreviews();
  },

  // Dibuja imágenes existentes (✕ = marcar/desmarcar para borrar) y nuevas (✕ = quitar)
  renderImagePreviews() {
    const preview = document.getElementById('image-preview');
    if (!preview) return;

    const existing = this.existingImages.map((img, i) => {
      const btn = h('button', { type: 'button', className: 'image-remove-btn', 'aria-label': 'Eliminar imagen' }, '✕');
      btn.addEventListener('click', () => {
        img.removed = !img.removed;
        this.renderImagePreviews();
      });
      return h('div', { className: `image-preview-item${img.removed ? ' marked-for-deletion' : ''}` },
        h('img', { src: adminSrc(img.url), alt: `Imagen ${i + 1}` }), btn);
    });

    const added = this.newImages.map((img, i) => {
      const btn = h('button', { type: 'button', className: 'image-remove-btn', 'aria-label': 'Eliminar imagen' }, '✕');
      btn.addEventListener('click', () => {
        URL.revokeObjectURL(img.preview);
        this.newImages.splice(i, 1);
        this.renderImagePreviews();
      });
      return h('div', { className: 'image-preview-item' },
        h('img', { src: img.preview, alt: `Nueva ${i + 1}` }), btn, h('span', { className: 'image-badge' }, 'Nueva'));
    });

    preview.replaceChildren(...existing, ...added);
  },

  async handleProductSubmit(e) {
    e.preventDefault();

    const name = document.getElementById('product-name').value.trim();
    const price = parseFloat(document.getElementById('product-price').value);
    const description = document.getElementById('product-description').value.trim();
    const categoryId = document.getElementById('product-category').value;
    const sortOrder = parseInt(document.getElementById('product-sort-order').value) || 0;
    const active = document.getElementById('product-active').checked;

    if (!name) return this.showFormMessage('El nombre es requerido', 'error');
    if (isNaN(price) || price < 0) return this.showFormMessage('Precio inválido', 'error');
    if (!categoryId) return this.showFormMessage('Selecciona una categoría', 'error');

    // Medidas en pies/pulgadas y peso en libras → se guardan en cm y kg
    // (vacío = valor estándar para el cálculo de envío)
    const measures = {
      length_cm: this.readFtIn('product-length') ?? 30,
      width_cm: this.readFtIn('product-width') ?? 20,
      height_cm: this.readFtIn('product-height') ?? 10,
      weight_kg: lbToKg(document.getElementById('product-weight-lb').value) ?? 1
    };

    // Tamaños (opcional): se validan antes de guardar
    const sizesResult = SizesEditor.read();
    if (sizesResult.error) return this.showFormMessage(sizesResult.error, 'error');

    const wasEditing = this.isEditing;
    this.setFormLoading(true);
    this.hideFormMessage();

    try {
      const uploaded = await this.uploadImages(this.newImages.map(i => i.file));
      const kept = this.existingImages.filter(i => !i.removed).map(i => i.url);

      const productData = {
        name,
        price,
        description,
        category_id: Number(categoryId),
        sort_order: sortOrder,
        active,
        images: [...kept, ...uploaded],
        ...measures
      };
      // Solo se envían si las columnas existen en la BD (si no, se guardaría con error)
      if (this.flagsAvailable) {
        productData.is_new = this.getFlag('product-is-new');
        productData.is_popular = this.getFlag('product-is-popular');
      }

      const query = wasEditing
        ? supabase.from('products').update(productData).eq('id', this.currentProductId).select('id').single()
        : supabase.from('products').insert({ ...productData, slug: this.makeSlug(name) }).select('id').single();
      const { data: saved, error } = await query;
      if (error) throw error;

      // Guardar los tamaños del producto
      await SizesEditor.save(saved?.id ?? this.currentProductId, sizesResult.sizes);

      this.showFormMessage(wasEditing ? 'Producto actualizado correctamente' : 'Producto creado correctamente', 'success');
      setTimeout(() => {
        this.closeProductModal();
        this.loadProducts();
      }, 1500);
    } catch (error) {
      console.error('Error saving product:', error);
      this.showFormMessage(`Error: ${error.message}`, 'error');
    } finally {
      this.setFormLoading(false);
    }
  },

  // slug es obligatorio y único en la tabla products
  makeSlug(name) {
    return `${slugify(name)}-${Date.now().toString(36)}`;
  },

  async uploadImages(files) {
    const urls = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = file.type === 'image/webp' ? 'webp' : (file.name.split('.').pop() || 'img');
      const filePath = `products/${Date.now()}-${i}-${baseName(file.name)}.${ext}`;

      const { error } = await supabase.storage
        .from('product-images')
        .upload(filePath, file, { contentType: file.type, upsert: false });
      if (error) throw new Error(`Error subiendo imagen ${i + 1}: ${error.message}`);

      const { data } = supabase.storage.from('product-images').getPublicUrl(filePath);
      urls.push(data.publicUrl);
    }
    return urls;
  },

  async duplicateProduct(productId) {
    const product = this.findProduct(productId);
    if (!product) return;

    try {
      const name = `${product.name} (Copia)`;
      const { data: copy, error } = await supabase.from('products').insert({
        name,
        slug: this.makeSlug(name),
        price: product.price,
        description: product.description || '',
        category_id: product.category_id,
        sort_order: (product.sort_order || 0) + 1,
        active: false, // las copias empiezan inactivas
        images: product.images || [],
        weight_kg: product.weight_kg,
        length_cm: product.length_cm,
        width_cm: product.width_cm,
        height_cm: product.height_cm
      }).select('id').single();
      if (error) throw error;

      // La copia lleva los mismos tamaños
      await SizesEditor.copy(product.product_sizes, copy.id);

      this.showMessage('Producto duplicado correctamente', 'success');
      this.loadProducts();
    } catch (error) {
      console.error('Error duplicating product:', error);
      this.showMessage(`Error al duplicar: ${error.message}`, 'error');
    }
  },

  openDeleteModal(productId) {
    const product = this.findProduct(productId);
    this.currentProductId = product ? product.id : null;
    const nameEl = document.getElementById('delete-product-name');
    if (nameEl) nameEl.textContent = product?.name || '';
    document.getElementById('delete-modal')?.showModal();
  },

  closeDeleteModal() {
    document.getElementById('delete-modal')?.close();
    this.currentProductId = null;
  },

  async confirmDelete() {
    if (!this.currentProductId) return;

    const confirmBtn = document.getElementById('confirm-delete-btn');
    const originalText = confirmBtn.textContent;
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Eliminando...';

    try {
      // order_items conserva nombre y precio (product_id pasa a null)
      const { error } = await supabase.from('products').delete().eq('id', this.currentProductId);
      if (error) throw error;

      this.showMessage('Producto eliminado correctamente', 'success');
      this.closeDeleteModal();
      this.loadProducts();
    } catch (error) {
      console.error('Error deleting product:', error);
      this.showMessage(`Error al eliminar: ${error.message}`, 'error');
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = originalText;
    }
  },

  showMessage(message, type) {
    flashMessage('products-message', message, type);
  },

  showFormMessage(message, type) {
    const el = document.getElementById('product-form-message');
    if (!el) return;
    el.textContent = message;
    el.className = `form-message form-message-${type}`;
    el.style.display = 'block';
  },

  hideFormMessage() {
    const el = document.getElementById('product-form-message');
    if (el) {
      el.style.display = 'none';
      el.className = 'form-message';
    }
  },

  setFormLoading(loading) {
    const submitBtn = document.getElementById('product-submit-btn');
    const cancelBtn = document.getElementById('product-cancel-btn');
    if (submitBtn) {
      submitBtn.disabled = loading;
      submitBtn.textContent = loading
        ? (this.isEditing ? 'Guardando...' : 'Creando...')
        : (this.isEditing ? 'Guardar Cambios' : 'Crear Producto');
    }
    if (cancelBtn) cancelBtn.disabled = loading;
    document.querySelectorAll('#product-form input, #product-form select, #product-form textarea')
      .forEach(input => { input.disabled = loading; });
  }
};

window.AdminProducts = AdminProducts;
export default AdminProducts;
