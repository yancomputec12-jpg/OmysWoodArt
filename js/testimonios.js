// Testimonios de la página principal (se crean/aprueban en Admin → Reseñas).
// Carrusel: 4 a la vez en computadora, 2 en tableta, 1 en celular.
// Avanza solo, de uno en uno, y se pausa al pasar el ratón o tocar una reseña.
// La foto (opcional) está en la columna "storage_path".
import supabase from './supabase-client.js';
import { h } from './dom.js';
import { t } from './i18n.js';

const ROTATE_MS = 6000;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Solo direcciones web o archivos del propio sitio
const isSafeImage = (url) => typeof url === 'string' && /^(https:\/\/|assets\/|images\/)/i.test(url);

let items = [];
const state = { index: 0, perView: 1, timer: null, paused: false, animating: false };
const $ = (id) => document.getElementById(id);

async function loadTestimonials() {
  try {
    const { data, error } = await supabase
      .from('testimonials')
      .select('id, name, text, project, rating, storage_path')
      .eq('active', true)
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });

    if (error) throw error;
    renderTestimonials(data || []);
  } catch (error) {
    console.error('Error loading testimonials:', error);
    renderTestimonials([]);
  }
}

function testimonialCard(item) {
  const stars = Math.max(0, Math.min(5, parseInt(item.rating) || 0));
  const photo = isSafeImage(item.storage_path)
    ? h('img', { src: item.storage_path, alt: item.project ? `${item.project} — ${item.name}` : `${t('testimonials.photoOf')} ${item.name}`, className: 'testimonial-photo', loading: 'lazy' })
    : null;

  return h('article', { className: `card testimonial-card${photo ? ' has-photo' : ''}` },
    photo,
    h('div', { className: 'testimonial-content' },
      stars > 0 && h('div', { className: 'testimonial-stars', 'aria-label': `${stars} ${t('testimonials.stars')}` },
        '★'.repeat(stars) + '☆'.repeat(5 - stars)),
      h('p', { className: 'testimonial-text' }, `“${item.text}”`),
      h('div', { className: 'testimonial-author' },
        h('span', { className: 'testimonial-name' }, item.name),
        item.project && h('span', { className: 'testimonial-project' }, item.project)
      )
    )
  );
}

function perViewFor(width) {
  if (width >= 1100) return 4;
  if (width >= 700) return 2;
  return 1;
}

// Dibuja las tarjetas + copias de las primeras al final (para que la vuelta sea continua)
function renderTestimonials(list) {
  items = list;
  const carousel = $('testimonials-carousel');
  const track = $('testimonials-grid');
  const empty = $('testimonials-empty');
  if (!carousel || !track) return;

  stop();
  if (empty) empty.style.display = items.length ? 'none' : 'block';
  carousel.hidden = items.length === 0;
  if (!items.length) {
    track.replaceChildren();
    return;
  }

  state.perView = Math.min(perViewFor(window.innerWidth), items.length);
  carousel.style.setProperty('--per-view', state.perView);
  const canRotate = items.length > state.perView;
  carousel.classList.toggle('is-static', !canRotate);

  const cards = items.map(testimonialCard);
  const clones = canRotate
    ? items.slice(0, state.perView).map(item => {
        const clone = testimonialCard(item);
        clone.setAttribute('aria-hidden', 'true');
        return clone;
      })
    : [];
  track.replaceChildren(...cards, ...clones);

  renderDots(canRotate);
  state.index = 0;
  moveTo(0, false);
  if (canRotate) start();
}

function renderDots(show) {
  const dots = $('testimonials-dots');
  if (!dots) return;
  dots.replaceChildren(...(show ? items.map((_, i) =>
    h('button', { type: 'button', className: 'tc-dot', dataset: { index: String(i) }, 'aria-label': `${i + 1} / ${items.length}` })
  ) : []));
  updateDots();
}

function updateDots() {
  const active = state.index % Math.max(items.length, 1);
  document.querySelectorAll('#testimonials-dots .tc-dot').forEach((dot, i) => {
    dot.classList.toggle('active', i === active);
    dot.setAttribute('aria-current', i === active ? 'true' : 'false');
  });
}

// Mueve el carrusel a la posición "index" (en tarjetas)
function moveTo(index, animate = true) {
  const track = $('testimonials-grid');
  const first = track?.firstElementChild;
  if (!track || !first) return;
  const gap = parseFloat(getComputedStyle(track).columnGap || getComputedStyle(track).gap) || 0;
  const step = first.getBoundingClientRect().width + gap;

  track.style.transition = animate && !reduceMotion() ? '' : 'none';
  track.style.transform = `translateX(${-index * step}px)`;
  state.index = index;
  updateDots();
}

function next() {
  if (state.animating || items.length <= state.perView) return;
  state.animating = true;
  moveTo(state.index + 1);
  // Al llegar a las copias del final, vuelve al inicio sin que se note
  setTimeout(() => {
    if (state.index >= items.length) moveTo(0, false);
    state.animating = false;
  }, reduceMotion() ? 0 : 750);
}

function prev() {
  if (state.animating || items.length <= state.perView) return;
  if (state.index === 0) {
    moveTo(items.length, false); // salta a la copia, luego retrocede con animación
    requestAnimationFrame(() => requestAnimationFrame(() => moveTo(items.length - 1)));
  } else {
    moveTo(state.index - 1);
  }
}

function start() {
  stop();
  if (reduceMotion()) return; // sin movimiento automático si el usuario lo prefiere
  state.timer = setInterval(() => {
    if (!state.paused && !document.hidden) next();
  }, ROTATE_MS);
}

function stop() {
  clearInterval(state.timer);
  state.timer = null;
}

function restart() {
  if (items.length > state.perView) start();
}

function bindCarousel() {
  const carousel = $('testimonials-carousel');
  if (!carousel) return;

  carousel.querySelector('.tc-next')?.addEventListener('click', () => { next(); restart(); });
  carousel.querySelector('.tc-prev')?.addEventListener('click', () => { prev(); restart(); });
  $('testimonials-dots')?.addEventListener('click', (e) => {
    const dot = e.target.closest('.tc-dot');
    if (dot) { moveTo(Number(dot.dataset.index)); restart(); }
  });

  // Pausa mientras el visitante lee
  const pause = () => { state.paused = true; };
  const resume = () => { state.paused = false; };
  carousel.addEventListener('mouseenter', pause);
  carousel.addEventListener('mouseleave', resume);
  carousel.addEventListener('focusin', pause);
  carousel.addEventListener('focusout', resume);

  // Deslizar con el dedo en celular
  let touchX = null;
  carousel.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; pause(); }, { passive: true });
  carousel.addEventListener('touchend', (e) => {
    if (touchX !== null) {
      const dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 40) { (dx < 0 ? next : prev)(); restart(); }
    }
    touchX = null;
    resume();
  });

  // Al cambiar el tamaño de la pantalla, recalcular cuántas se ven
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (items.length && perViewFor(window.innerWidth) !== state.perView) renderTestimonials(items);
      else moveTo(state.index, false);
    }, 200);
  });
}

// Al cambiar de idioma, volver a dibujar (textos como "de 5 estrellas")
document.addEventListener('langchange', () => {
  if (items.length) renderTestimonials(items);
});

function init() {
  bindCarousel();
  loadTestimonials();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

export { renderTestimonials };
