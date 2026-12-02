// Utilidades de imágenes para el panel admin

// Comprime una imagen a WebP. Si algo falla, devuelve el archivo original.
export function compressImage(file, { maxWidth = 1200, maxHeight = 1200, quality = 0.8 } = {}) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      let { width, height } = image;
      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);

      canvas.toBlob((blob) => {
        if (!blob) return resolve(file);
        const ext = blob.type === 'image/webp' ? 'webp' : 'png';
        resolve(new File([blob], `${baseName(file.name)}.${ext}`, { type: blob.type, lastModified: Date.now() }));
      }, 'image/webp', quality);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };

    image.src = url;
  });
}

// Nombre de archivo seguro para Storage (sin espacios, acentos ni símbolos)
export function baseName(name) {
  return String(name || 'imagen')
    .replace(/\.[^/.]+$/, '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'imagen';
}

export function slugify(text) {
  return baseName(text).toLowerCase();
}

// Las rutas relativas guardadas en BD (ej. "assets/x.jpg") son relativas a la raíz del sitio
export function adminSrc(url) {
  if (!url) return '../assets/hero-banner.jpg';
  return /^(https?:|data:|blob:|\/|\.\.\/)/i.test(url) ? url : `../${url}`;
}

// Muestra un mensaje temporal dentro de un contenedor (.message)
export function flashMessage(containerId, message, type) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const div = document.createElement('div');
  div.className = `message message-${type}`;
  div.textContent = message;
  container.replaceChildren(div);
  container.style.display = 'block';

  clearTimeout(container._hideTimer);
  container._hideTimer = setTimeout(() => {
    container.style.display = 'none';
    container.replaceChildren();
  }, 4000);
}
