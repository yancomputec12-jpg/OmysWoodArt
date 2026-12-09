// Formulario público "¿Tienes una opinión? Deja tu reseña".
// La reseña se guarda OCULTA (active = false): aparece en la página solo
// cuando el administrador la aprueba en Admin → Reseñas (interruptor "Visible").
import supabase from './supabase-client.js';
import { t } from './i18n.js';

const MAX_TEXT = 600;
const $ = (id) => document.getElementById(id);
let rating = 0;

function setRating(value) {
  rating = value;
  $('review-stars')?.querySelectorAll('button').forEach(b => {
    const v = Number(b.dataset.value);
    b.classList.toggle('on', v <= value);
    b.setAttribute('aria-pressed', v === value ? 'true' : 'false');
  });
}

function showMessage(text, type) {
  const el = $('review-message');
  if (!el) return;
  el.textContent = text;
  el.className = `quote-form-message ${type}`;
}

function openForm() {
  const modal = $('review-modal');
  if (!modal) return;
  $('review-form').reset();
  setRating(0);
  showMessage('', '');
  updateCounter();
  $('review-submit').disabled = false;
  modal.showModal();
}

function updateCounter() {
  const text = $('review-text');
  const counter = $('review-counter');
  if (text && counter) counter.textContent = `${text.value.length} / ${MAX_TEXT}`;
}

async function submit(e) {
  e.preventDefault();
  const name = $('review-name').value.trim();
  const project = $('review-project').value.trim();
  const text = $('review-text').value.trim();
  const submitBtn = $('review-submit');

  // Trampa anti-spam: simula éxito sin guardar nada
  if ($('review-website').value.trim()) {
    showMessage(t('review.thanks'), 'success');
    return;
  }

  if (!rating) return showMessage(t('review.errRating'), 'error');
  if (!name) return showMessage(t('review.errName'), 'error');
  if (text.length < 10) return showMessage(t('review.errText'), 'error');

  submitBtn.disabled = true;
  submitBtn.textContent = t('review.sending');
  try {
    const { error } = await supabase.from('testimonials').insert({
      name: name.slice(0, 80),
      project: project.slice(0, 80),
      text: text.slice(0, MAX_TEXT),
      rating,
      active: false, // pendiente de aprobación
      sort_order: 999
    });
    if (error) throw error;

    showMessage(t('review.thanks'), 'success');
    $('review-form').reset();
    setRating(0);
    updateCounter();
    setTimeout(() => $('review-modal')?.close(), 3500);
  } catch (error) {
    console.error('Error saving review:', error);
    showMessage(t('review.fail'), 'error');
    submitBtn.disabled = false;
  } finally {
    submitBtn.textContent = t('review.submit');
  }
}

function init() {
  const modal = $('review-modal');
  if (!modal) return;

  $('review-open-btn')?.addEventListener('click', openForm);
  modal.querySelector('.product-modal-close')?.addEventListener('click', () => modal.close());
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });
  $('review-form')?.addEventListener('submit', submit);
  $('review-text')?.addEventListener('input', updateCounter);
  $('review-stars')?.addEventListener('click', (e) => {
    const star = e.target.closest('button[data-value]');
    if (star) setRating(Number(star.dataset.value));
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
