// Selector de pintura / acabado para el detalle del producto.
// Las pinturas vienen de la tabla "paints" (Admin → Productos → Pinturas y colores).
// Cada pintura se muestra con su FOTO (lata, marca o muestra); al elegirla aparece una vista
// más grande. Si una pintura aún no tiene foto, se muestra un ícono neutro de brocha.
import { formatMoney } from './supabase-client.js';
import { h } from './dom.js';
import { t } from './i18n.js';

const isSafePhoto = (url) => typeof url === 'string' && /^https:\/\//i.test(url);
const BRUSH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.4 2.6a2 2 0 0 1 2.9 2.9L11 15.8 8.2 13Z"/><path d="M7 14c-1.7 0-3 1.3-3 3 0 1.3-1 2-2 2 1 1.3 2.6 2 4.3 2C8.9 21 11 19 11 16.3"/></svg>';

export function paintLabel(paint) {
  const extra = Number(paint.extra_price) || 0;
  return extra > 0 ? `${paint.name} (+$${formatMoney(extra)})` : paint.name;
}

function swatchVisual(paint) {
  if (isSafePhoto(paint.image_url)) {
    return h('img', { className: 'paint-swatch-photo', src: paint.image_url, alt: '', loading: 'lazy' });
  }
  const placeholder = h('span', { className: 'paint-swatch-photo paint-swatch-nophoto' });
  placeholder.innerHTML = BRUSH_ICON; // ícono estático, sin datos de usuario
  return placeholder;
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
  const preview = h('figure', { className: 'paint-preview', hidden: true });
  const options = h('div', { className: 'paint-options', role: 'radiogroup', 'aria-label': t('paint.aria') });

  const select = (paint, button) => {
    options.querySelectorAll('.paint-swatch').forEach(b => {
      b.classList.toggle('active', b === button);
      b.setAttribute('aria-checked', b === button ? 'true' : 'false');
    });
    selectedText.textContent = `${t('paint.selected')}: ${paintLabel(paint)}`;

    // Vista grande de la foto de la pintura elegida
    if (isSafePhoto(paint.image_url)) {
      preview.replaceChildren(
        h('img', { src: paint.image_url, alt: paint.name }),
        h('figcaption', {}, paint.name)
      );
      preview.hidden = false;
    } else {
      preview.hidden = true;
      preview.replaceChildren();
    }
    onChange(paint);
  };

  const buttons = paints.map(paint => {
    const button = h('button', {
      type: 'button',
      className: 'paint-swatch has-photo',
      role: 'radio',
      'aria-checked': 'false',
      title: paint.description || paint.name
    },
      swatchVisual(paint),
      h('span', { className: 'paint-swatch-name' }, paintLabel(paint))
    );
    button.addEventListener('click', () => select(paint, button));
    return button;
  });

  options.append(...buttons);
  container.replaceChildren(
    h('h3', { className: 'product-modal-section-title' }, t('paint.title')),
    options,
    selectedText,
    preview
  );

  select(paints[0], buttons[0]);
  return paints[0];
}
