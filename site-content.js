// Aplica las imágenes de marca configuradas en Admin → Marca (tabla site_content).
// Si no hay nada configurado, se quedan las imágenes por defecto de assets/.
import supabase from './supabase-client.js';

const isSafeUrl = (url) => typeof url === 'string' && /^https:\/\//i.test(url);

async function loadBrand() {
  try {
    const { data, error } = await supabase
      .from('site_content')
      .select('key, value')
      .in('key', ['hero_banner', 'logo_seal']);
    if (error) throw error;

    const content = Object.fromEntries((data || []).map(row => [row.key, row.value]));

    if (isSafeUrl(content.hero_banner)) {
      const hero = document.querySelector('.hero-image');
      const source = document.querySelector('.hero-banner source');
      if (hero) hero.src = content.hero_banner;
      if (source) source.srcset = content.hero_banner;
    }
    if (isSafeUrl(content.logo_seal)) {
      const logo = document.querySelector('.logo-img');
      if (logo) logo.src = content.logo_seal;
    }
  } catch (error) {
    // Sin conexión o sin configuración: se usan las imágenes por defecto
  }
}

loadBrand();
