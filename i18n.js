// Idioma de la página (ES / EN). Los textos están en i18n-dict.js.
//
// En el HTML:
//   data-i18n="clave"              -> traduce el texto del elemento
//   data-i18n-placeholder="clave"  -> traduce el placeholder de un campo
//   data-i18n-aria="clave"         -> traduce el aria-label
//   data-i18n-alt="clave"          -> traduce el texto alternativo de una imagen
// En JavaScript: t('clave'). Al cambiar de idioma se emite el evento "langchange"
// para que el catálogo, el carrito, etc. se vuelvan a dibujar.
import { DICT } from './i18n-dict.js';

export const i18n = DICT;

function storedLang() {
  try {
    const lang = localStorage.getItem('lang');
    return DICT[lang] ? lang : 'es';
  } catch (e) {
    return 'es';
  }
}

// Se lee al cargar, para que todo se dibuje desde el principio en el idioma guardado
let currentLang = storedLang();

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = DICT[lang] ? lang : 'es';
}

export function t(key) {
  return DICT[currentLang][key] ?? DICT.es[key] ?? key;
}

export function applyLanguage() {
  document.documentElement.lang = currentLang;

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key === 'nav.theme') return; // el botón de tema lo maneja theme.js
    if (DICT[currentLang][key] !== undefined) el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.getAttribute('data-i18n-placeholder'));
  });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => {
    el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
  });
  document.querySelectorAll('[data-i18n-alt]').forEach(el => {
    el.alt = t(el.getAttribute('data-i18n-alt'));
  });

  if (window.Theme) window.Theme.updateButtonText();
  document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: currentLang } }));
}
