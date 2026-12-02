// Traducciones del sitio (ES / EN)
export const i18n = {
  es: {
    'welcome.eyebrow': 'Bienvenido a Omy\'s Wood Art',
    'welcome.title': 'Personaliza tu visita',
    'welcome.q1': 'Apariencia',
    'welcome.q2': 'Idioma',
    'welcome.q3': 'Música de fondo',
    'welcome.theme.light': 'Claro',
    'welcome.theme.dark': 'Oscuro',
    'welcome.lang.es': 'Español',
    'welcome.lang.en': 'English',
    'welcome.music.yes': 'Activar',
    'welcome.music.no': 'Sin música',
    'welcome.continue': 'Guardar preferencias',
    'nav.inicio': 'Inicio',
    'nav.nosotros': 'Nosotros',
    'nav.catalogo': 'Productos',
    'hero.title': 'De la madera a la obra.',
    'hero.subtitle': 'Construimos juntos. Creamos para durar.',
    'hero.whatsapp': 'Contactar por WhatsApp',
    'section.quienes-somos': 'Quiénes Somos',
    'section.servicios': 'Servicios',
    'section.proceso': 'Proceso',
    'section.catalogo': 'Todos los productos',
    'featured.new': 'Productos más recientes',
    'featured.popular': 'Los más populares',
    'section.testimonios': 'Testimonios',
    'footer.contacto': 'Contacto',
    'footer.redes': 'Redes',
    'footer.admin': 'Admin',
    'music.on': '♪ Música: ON',
    'music.off': '♪ Música: OFF',
    'music.activate': '♪ Activar Música',
    'proceso.step1.title': '1. Consulta',
    'proceso.step1.desc': 'Escuchamos tus ideas y necesidades para entender tu proyecto.',
    'proceso.step2.title': '2. Diseño y Presupuesto',
    'proceso.step2.desc': 'Desarrollamos el diseño y te presentamos una cotización detallada.',
    'proceso.step3.title': '3. Fabricación',
    'proceso.step3.desc': 'Creamos tu pieza a mano con maderas seleccionadas y acabados de calidad.',
    'proceso.step4.title': '4. Entrega e Instalación',
    'proceso.step4.desc': 'Entregamos e instalamos tu proyecto con cuidado profesional.'
  },
  en: {
    'welcome.eyebrow': 'Welcome to Omy\'s Wood Art',
    'welcome.title': 'Personalize your visit',
    'welcome.q1': 'Appearance',
    'welcome.q2': 'Language',
    'welcome.q3': 'Background music',
    'welcome.theme.light': 'Light',
    'welcome.theme.dark': 'Dark',
    'welcome.lang.es': 'Español',
    'welcome.lang.en': 'English',
    'welcome.music.yes': 'Turn on',
    'welcome.music.no': 'No music',
    'welcome.continue': 'Save preferences',
    'nav.inicio': 'Home',
    'nav.nosotros': 'About Us',
    'nav.catalogo': 'Products',
    'hero.title': 'From wood to work.',
    'hero.subtitle': 'We build together. We create to last.',
    'hero.whatsapp': 'Contact via WhatsApp',
    'section.quienes-somos': 'About Us',
    'section.servicios': 'Services',
    'section.proceso': 'Process',
    'section.catalogo': 'All products',
    'featured.new': 'Newest products',
    'featured.popular': 'Most popular',
    'section.testimonios': 'Testimonials',
    'footer.contacto': 'Contact',
    'footer.redes': 'Socials',
    'footer.admin': 'Admin',
    'music.on': '♪ Music: ON',
    'music.off': '♪ Music: OFF',
    'music.activate': '♪ Activate Music',
    'proceso.step1.title': '1. Consultation',
    'proceso.step1.desc': 'We listen to your ideas and needs to understand your project.',
    'proceso.step2.title': '2. Design and Quote',
    'proceso.step2.desc': 'We develop the design and present you with a detailed quote.',
    'proceso.step3.title': '3. Fabrication',
    'proceso.step3.desc': 'We create your piece by hand with selected woods and quality finishes.',
    'proceso.step4.title': '4. Delivery and Installation',
    'proceso.step4.desc': 'We deliver and install your project with professional care.'
  }
};

let currentLang = 'es';

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = i18n[lang] ? lang : 'es';
}

export function t(key) {
  return i18n[currentLang][key] || i18n.es[key] || key;
}

// Traduce todos los elementos con data-i18n (el botón de tema lo maneja theme.js)
export function applyLanguage() {
  document.documentElement.lang = currentLang;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key === 'nav.theme') return;
    if (i18n[currentLang][key]) el.textContent = t(key);
  });
  const close = document.getElementById('welcome-close');
  if (close) close.setAttribute('aria-label', currentLang === 'en' ? 'Close' : 'Cerrar');
  if (window.Theme) window.Theme.updateButtonText();
}
