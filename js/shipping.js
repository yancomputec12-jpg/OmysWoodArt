import supabase, { invokeFunction, formatMoney } from './supabase-client.js';
import { h } from './dom.js';

async function loadMunicipalities() {
  try {
    const { data, error } = await supabase
      .from('municipalities')
      .select('id, name, base_price')
      .eq('active', true)
      .order('name', { ascending: true });

    if (error) throw error;

    ['municipality-select', 'calc-municipality'].forEach(id => {
      const select = document.getElementById(id);
      if (!select) return;
      (data || []).forEach(m => {
        select.append(h('option', { value: String(m.id), dataset: { basePrice: String(m.base_price) } }, m.name));
      });
    });
  } catch (error) {
    console.error('Error loading municipalities:', error);
  }
}

function handleMunicipalityChange() {
  const select = document.getElementById('municipality-select');
  const infoDiv = document.getElementById('delivery-price-info');
  if (!select || !infoDiv) return;

  const selected = select.options[select.selectedIndex];
  if (!selected || !selected.value) {
    infoDiv.replaceChildren();
    return;
  }

  infoDiv.replaceChildren(
    h('div', { className: 'catalog-name' }, selected.textContent),
    h('div', { className: 'catalog-price' }, `Precio base: $${formatMoney(selected.dataset.basePrice)}`)
  );
}

function showResult(...nodes) {
  const calcResult = document.getElementById('calc-result');
  calcResult.style.display = 'block';
  calcResult.replaceChildren(...nodes);
}

const errorNode = (text) => h('div', { style: { color: 'var(--wood)' } }, text);

async function handleCalculate() {
  const ids = ['calc-municipality', 'calc-weight', 'calc-length', 'calc-width', 'calc-height', 'calc-amount', 'calc-result'];
  if (ids.some(id => !document.getElementById(id))) return;

  const val = (id) => document.getElementById(id).value;
  const num = (id) => parseFloat(val(id)) || 0;

  if (!val('calc-municipality')) {
    showResult(errorNode('Selecciona un municipio'));
    return;
  }

  try {
    const { ok, data } = await invokeFunction('calculate-shipping', {
      municipalityId: val('calc-municipality'),
      weightKg: num('calc-weight'),
      lengthCm: num('calc-length'),
      widthCm: num('calc-width'),
      heightCm: num('calc-height'),
      orderAmount: num('calc-amount')
    });

    if (!ok) {
      showResult(errorNode(`Error: ${data.error || 'Error desconocido'}`));
      return;
    }

    showResult(
      h('div', { className: 'catalog-name' }, 'Resultado del cálculo'),
      h('div', { className: 'catalog-meta' }, `Municipio: ${data.municipality}`),
      h('div', { className: 'catalog-meta' }, `Precio base: $${formatMoney(data.basePrice)}`),
      h('div', { className: 'catalog-meta' }, `Recargo por peso: $${formatMoney(data.weightSurcharge)}`),
      h('div', { className: 'catalog-meta' }, `Recargo por tamaño: $${formatMoney(data.sizeSurcharge)}`),
      h('div', { className: 'catalog-meta' }, `Volumen: ${formatMoney(data.volumeCm3)} cm³`),
      h('div', { className: 'catalog-price' }, `Precio de entrega: $${formatMoney(data.deliveryPrice)}`),
      data.freeDelivery && h('div', { className: 'catalog-status' }, '¡Entrega gratis!')
    );
  } catch (error) {
    showResult(errorNode(`Error: ${error.message}`));
  }
}

function init() {
  loadMunicipalities();

  const munSelect = document.getElementById('municipality-select');
  if (munSelect) munSelect.addEventListener('change', handleMunicipalityChange);

  const calcBtn = document.getElementById('calc-btn');
  if (calcBtn) calcBtn.addEventListener('click', handleCalculate);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
