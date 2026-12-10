// Aviso informativo del depósito, debajo de los botones para ordenar
// (detalle del producto y carrito). Texto fijo del diccionario, sin datos de usuario.
import { t } from './i18n.js';

export const orderNotice = () => `
  <p class="order-notice" role="note">
    <svg class="order-notice-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.6"/>
      <line x1="12" y1="11" x2="12" y2="17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="12" cy="7.6" r="1.1" fill="currentColor"/>
    </svg>
    <span data-i18n="notice.deposit">${t('notice.deposit')}</span>
  </p>`;
