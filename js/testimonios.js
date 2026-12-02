import supabase from './supabase-client.js';
import { h } from './dom.js';

async function loadTestimonials() {
  try {
    const { data, error } = await supabase
      .from('testimonials')
      .select('id, name, text, project, rating')
      .eq('active', true)
      .order('sort_order', { ascending: true });

    if (error) throw error;
    renderTestimonials(data || []);
  } catch (error) {
    console.error('Error loading testimonials:', error);
    showEmpty(true);
  }
}

function renderTestimonials(testimonials) {
  const grid = document.getElementById('testimonials-grid');

  if (!testimonials.length) {
    showEmpty(true);
    return;
  }

  showEmpty(false);
  if (!grid) return;

  grid.replaceChildren(...testimonials.map(t => {
    const stars = Math.max(0, Math.min(5, parseInt(t.rating) || 0));
    const rating = stars ? '★'.repeat(stars) + '☆'.repeat(5 - stars) : '';
    return h('div', { className: 'card scroll-reveal' },
      h('div', { className: 'catalog-info' },
        h('div', { className: 'catalog-name' }, t.name),
        rating && h('div', { style: { color: 'var(--accent)', fontSize: '0.875rem' } }, rating),
        h('p', { style: { color: 'var(--ink-soft)', marginTop: '0.5rem' } }, t.text),
        t.project && h('div', { className: 'catalog-meta' }, `Proyecto: ${t.project}`)
      )
    );
  }));
}

function showEmpty(show) {
  const grid = document.getElementById('testimonials-grid');
  const emptyDiv = document.getElementById('testimonials-empty');
  if (show && grid) grid.replaceChildren();
  if (emptyDiv) emptyDiv.style.display = show ? 'block' : 'none';
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', loadTestimonials);
} else {
  loadTestimonials();
}
