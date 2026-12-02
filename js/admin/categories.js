// Admin → Categorías: crear, renombrar, ocultar/mostrar, ordenar y borrar categorías.
import supabase from '../supabase-client.js';
import { h } from '../dom.js';
import { flashMessage } from './image-utils.js';

const AdminCategories = {
  categories: [],
  productCounts: {},
  initialized: false,

  async init() {
    if (!this.initialized) {
      this.bindEvents();
      this.initialized = true;
    }
    await this.load();
  },

  bindEvents() {
    document.getElementById('category-add-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('category-new-name');
      this.create(input.value).then(ok => { if (ok) input.value = ''; });
    });

    const list = document.getElementById('categories-list');
    // Guardar nombre / orden al pulsar Enter o salir del campo
    list?.addEventListener('change', (e) => {
      const row = e.target.closest('.category-row');
      if (!row) return;
      if (e.target.matches('.category-name-input')) this.rename(row.dataset.id, e.target);
      if (e.target.matches('.category-order-input')) this.reorder(row.dataset.id, e.target);
      if (e.target.matches('.category-active-toggle')) this.toggleActive(row.dataset.id, e.target);
    });
    list?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('input[type="text"], input[type="number"]')) {
        e.preventDefault();
        e.target.blur();
      }
    });
    list?.addEventListener('click', (e) => {
      const btn = e.target.closest('.category-delete-btn');
      if (btn) this.remove(btn.closest('.category-row').dataset.id);
    });
  },

  async load() {
    try {
      const [cats, prods] = await Promise.all([
        supabase.from('categories').select('id, name, active, sort_order')
          .order('sort_order', { ascending: true }).order('id', { ascending: true }),
        supabase.from('products').select('category_id')
      ]);
      if (cats.error) throw cats.error;

      this.categories = cats.data || [];
      this.productCounts = {};
      (prods.data || []).forEach(p => {
        if (p.category_id) this.productCounts[p.category_id] = (this.productCounts[p.category_id] || 0) + 1;
      });
      this.render();
    } catch (error) {
      console.error('Error loading categories:', error);
      this.showMessage('Error al cargar categorías', 'error');
    }
  },

  find(id) {
    return this.categories.find(c => String(c.id) === String(id));
  },

  render() {
    const list = document.getElementById('categories-list');
    const empty = document.getElementById('categories-empty');
    if (!list) return;

    if (empty) empty.style.display = this.categories.length ? 'none' : 'block';
    list.replaceChildren(...this.categories.map(cat => {
      const count = this.productCounts[cat.id] || 0;
      return h('div', { className: `category-row${cat.active ? '' : ' is-hidden'}`, dataset: { id: String(cat.id) } },
        h('div', { className: 'category-main' },
          h('input', {
            type: 'text', className: 'category-name-input', value: cat.name, maxLength: 60,
            'aria-label': `Nombre de la categoría ${cat.name}`
          }),
          h('span', { className: 'category-count' }, count === 1 ? '1 producto' : `${count} productos`)
        ),
        h('div', { className: 'category-controls' },
          h('label', { className: 'category-order' },
            h('span', {}, 'Orden'),
            h('input', { type: 'number', className: 'category-order-input', value: String(cat.sort_order ?? 0), min: '0', 'aria-label': `Orden de ${cat.name}` })
          ),
          h('label', { className: 'category-visible' },
            h('span', {}, 'Visible'),
            h('span', { className: 'toggle-switch' },
              h('input', { type: 'checkbox', className: 'category-active-toggle', checked: !!cat.active, 'aria-label': `Mostrar ${cat.name} en la página` }),
              h('span', { className: 'toggle-slider' })
            )
          ),
          h('button', { type: 'button', className: 'btn-icon btn-delete category-delete-btn', 'aria-label': `Borrar ${cat.name}`, title: 'Borrar categoría' }, '🗑️')
        )
      );
    }));
  },

  // Crea una categoría. Devuelve la fila creada o null. La usa también el formulario de productos
  // (que pasa su propia función "notify" para mostrar los mensajes dentro del formulario).
  async create(rawName, notify = (msg, type) => this.showMessage(msg, type)) {
    const name = String(rawName || '').trim();
    if (!name) {
      notify('Escribe el nombre de la categoría', 'error');
      return null;
    }
    if (!this.initialized && !this.categories.length) await this.load();
    if (this.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) {
      notify(`Ya existe la categoría "${name}"`, 'error');
      return null;
    }

    const btn = document.getElementById('category-add-btn');
    if (btn) btn.disabled = true;
    try {
      const nextOrder = this.categories.reduce((max, c) => Math.max(max, c.sort_order || 0), 0) + 1;
      // El "slug" lo genera la base de datos automáticamente
      const { data, error } = await supabase.from('categories')
        .insert({ name, sort_order: nextOrder, active: true })
        .select('id, name, active, sort_order')
        .single();
      if (error) throw error;

      this.categories.push(data);
      this.render();
      notify(`Categoría "${name}" creada`, 'success');
      document.dispatchEvent(new CustomEvent('categories-changed', { detail: { created: data } }));
      return data;
    } catch (error) {
      console.error('Error creating category:', error);
      notify(`Error: ${error.message}`, 'error');
      return null;
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async rename(id, input) {
    const cat = this.find(id);
    const name = input.value.trim();
    if (!cat || name === cat.name) return;
    if (!name) {
      input.value = cat.name;
      this.showMessage('El nombre no puede quedar vacío', 'error');
      return;
    }
    await this.save(cat, { name }, () => { input.value = cat.name; }, `Nombre guardado: "${name}"`);
  },

  async reorder(id, input) {
    const cat = this.find(id);
    const sortOrder = Math.max(0, parseInt(input.value) || 0);
    if (!cat || sortOrder === cat.sort_order) return;
    const ok = await this.save(cat, { sort_order: sortOrder }, () => { input.value = cat.sort_order; }, 'Orden guardado');
    if (ok) {
      this.categories.sort((a, b) => (a.sort_order - b.sort_order) || (a.id - b.id));
      this.render();
    }
  },

  async toggleActive(id, input) {
    const cat = this.find(id);
    if (!cat) return;
    const active = input.checked;
    const ok = await this.save(cat, { active }, () => { input.checked = !active; },
      active ? `"${cat.name}" visible en la página` : `"${cat.name}" oculta en la página`);
    if (ok) input.closest('.category-row')?.classList.toggle('is-hidden', !active);
  },

  async save(cat, changes, revert, successText) {
    try {
      const { error } = await supabase.from('categories').update(changes).eq('id', cat.id);
      if (error) throw error;
      Object.assign(cat, changes);
      this.showMessage(successText, 'success');
      document.dispatchEvent(new CustomEvent('categories-changed'));
      return true;
    } catch (error) {
      console.error('Error saving category:', error);
      revert();
      this.showMessage(`Error: ${error.message}`, 'error');
      return false;
    }
  },

  async remove(id) {
    const cat = this.find(id);
    if (!cat) return;
    const count = this.productCounts[cat.id] || 0;
    const warning = count
      ? `\n\n${count === 1 ? '1 producto quedará' : `${count} productos quedarán`} sin categoría (no se borran).`
      : '';
    if (!confirm(`¿Borrar la categoría "${cat.name}"?${warning}`)) return;

    try {
      const { error } = await supabase.from('categories').delete().eq('id', cat.id);
      if (error) throw error;
      this.categories = this.categories.filter(c => c !== cat);
      this.render();
      this.showMessage(`Categoría "${cat.name}" borrada`, 'success');
      document.dispatchEvent(new CustomEvent('categories-changed'));
    } catch (error) {
      console.error('Error deleting category:', error);
      this.showMessage(`Error: ${error.message}`, 'error');
    }
  },

  showMessage(message, type) {
    flashMessage('categories-message', message, type);
  }
};

window.AdminCategories = AdminCategories;
export default AdminCategories;
