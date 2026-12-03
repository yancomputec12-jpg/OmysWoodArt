// Selector de pintura / acabado para el detalle del producto.
// Las pinturas vienen de la tabla "paints" de Supabase.
import { formatMoney } from './supabase-client.js';
import { h } from './dom.js';
import { t } from './i18n.js';

const SAFE_COLOR = /^#[0-9a-f]{3,8}$/i;

export function paintLabel(paint) {
  const extra = Number(paint.extra_price) || 0;
  return extra > 0 ? `${paint.name} (+$${formatMoney(extra)})` : paint.name;
}

// Crea el selector dentro de "container". Llama a onChange(paint) al elegir.
// Devuelve la pintura preseleccionada (la primera) o null si no hay.
export function renderPaintPicker(container, paints, onChange) {
  if (!container) return null;
  if (!paints || paints.length === 0) {
    container.hidden = true;
    container.replaceChildren();
    return null;
  }

  container.hidden = false;
  const selectedText = h('p', { className: 'catalog-meta paint-selected' });
  const options = h('div', { className: 'paint-options', role: 'radiogroup', 'aria-label': t('paint.aria') });

  const select = (paint, button) => {
    options.querySelectorAll('.paint-swatch').forEach(b => {
      b.classList.toggle('active', b === button);
      b.setAttribute('aria-checked', b === button ? 'true' : 'false');
    });
    selectedText.textContent = `${t('paint.selected')}: ${paintLabel(paint)}`;
    onChange(paint);
  };

  const buttons = paints.map(paint => {
    const color = SAFE_COLOR.test(paint.color_hex || '') ? paint.color_hex : 'var(--line)';
    const button = h('button', {
      type: 'button',
      className: 'paint-swatch',
      role: 'radio',
      'aria-checked': 'false',
      title: paint.description || paint.name
    },
      h('span', { className: 'paint-swatch-color', style: { backgroundColor: color } }),
      h('span', { className: 'paint-swatch-name' }, paintLabel(paint))
    );
    button.addEventListener('click', () => select(paint, button));
    return button;
  });

  options.append(...buttons);
  container.replaceChildren(
    h('h3', { className: 'product-modal-section-title' }, t('paint.title')),
    options,
    selectedText
  );

  select(paints[0], buttons[0]);
  return paints[0];
}
