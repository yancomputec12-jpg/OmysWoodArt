// Helper para crear elementos sin innerHTML (seguro con datos de usuario).
// h('div', { className: 'x', dataset: { id: 1 } }, 'texto', otroNodo)
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (key in el && key !== 'list') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

// Rellena un <select> con opciones, conservando la primera opción (placeholder) si se indica
export function fillSelect(select, items, { placeholder, value = 'id', label = 'name' } = {}) {
  if (!select) return;
  const current = select.value;
  select.replaceChildren();
  if (placeholder !== undefined) select.append(h('option', { value: '' }, placeholder));
  for (const item of items) {
    const text = typeof label === 'function' ? label(item) : item[label];
    select.append(h('option', { value: String(item[value]) }, text));
  }
  if (current) select.value = current;
}

// Imagen con respaldo si falla la carga
export function img(src, alt, className, fallback = 'assets/hero-banner.jpg') {
  const el = h('img', { src: src || fallback, alt: alt || '', className });
  el.addEventListener('error', () => {
    if (!el.src.endsWith(fallback)) el.src = fallback;
  }, { once: true });
  return el;
}
