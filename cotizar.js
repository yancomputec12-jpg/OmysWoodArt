import supabase from './supabase-client.js';

const WHATSAPP_NUMBER = '19395992658'; // 939-599-2658

async function loadData() {
  try {
    const [munRes, prodRes] = await Promise.all([
      supabase.from('municipalities').select('id, name').eq('active', true).order('name'),
      supabase.from('products').select('id, name').eq('active', true).order('name')
    ]);

    const munSelect = document.getElementById('lead-municipality');
    if (munSelect && munRes.data) {
      munRes.data.forEach(m => munSelect.append(new Option(m.name, String(m.id))));
    }

    const prodSelect = document.getElementById('lead-product');
    if (prodSelect && prodRes.data) {
      prodRes.data.forEach(p => prodSelect.append(new Option(p.name, String(p.id))));
    }
  } catch (error) {
    console.error('Error loading data:', error);
  }
}

function showResult(text, color) {
  const resultDiv = document.getElementById('lead-result');
  if (!resultDiv) return;
  const msg = document.createElement('div');
  msg.style.color = color;
  msg.textContent = text;
  resultDiv.replaceChildren(msg);
  resultDiv.style.display = 'block';
}

const value = (id) => (document.getElementById(id)?.value || '').trim();

async function handleSubmit(e) {
  e.preventDefault();
  const form = e.target;

  const name = value('lead-name');
  const email = value('lead-email');
  const phone = value('lead-phone');
  const productId = value('lead-product');
  const municipalityId = value('lead-municipality');
  const message = value('lead-message');
  const website = value('lead-website');

  // Trampa anti-spam
  if (website) {
    showResult('Solicitud recibida.', 'var(--accent)');
    return;
  }

  if (!name) {
    showResult('Por favor ingresa tu nombre.', 'var(--wood)');
    return;
  }

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    const { error } = await supabase
      .from('leads')
      .insert({
        name,
        email,
        phone,
        message,
        product_id: productId || null,
        municipality_id: municipalityId || null,
        status: 'nuevo'
      });

    if (error) throw error;

    showResult('Cotización enviada correctamente.', 'var(--accent)');
    form.reset();
  } catch (error) {
    showResult(`Error: ${error.message}`, 'var(--wood)');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

function handleWhatsApp() {
  const name = value('lead-name');
  const message = value('lead-message');
  const productSelect = document.getElementById('lead-product');
  const productName = productSelect && productSelect.value
    ? productSelect.options[productSelect.selectedIndex].textContent
    : '';

  let text = `Hola Omy's Wood Art,\n\n`;
  if (name) text += `Soy ${name}.\n\n`;
  if (productName) text += `Me interesa cotizar: ${productName}\n\n`;
  if (message) text += `Mensaje: ${message}\n\n`;
  text += 'Gracias!';

  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

function init() {
  loadData();

  const form = document.getElementById('cotizar-form');
  if (form) form.addEventListener('submit', handleSubmit);

  const whatsappBtn = document.getElementById('whatsapp-btn');
  if (whatsappBtn) whatsappBtn.addEventListener('click', handleWhatsApp);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
