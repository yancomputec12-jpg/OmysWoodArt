// Theme toggle functionality
const Theme = {
  init() {
    this.updateButtonText();

    const themeToggleBtn = document.getElementById('theme-toggle');
    if (!themeToggleBtn) return;

    themeToggleBtn.addEventListener('click', () => {
      this.toggleTheme();
    });
  },

  getSaved() {
    try {
      return localStorage.getItem('theme');
    } catch (e) {
      return null;
    }
  },

  setInitialTheme() {
    const savedTheme = this.getSaved();
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = savedTheme === 'dark' || savedTheme === 'light'
      ? savedTheme
      : (prefersDark ? 'dark' : 'light');
    this.apply(theme, false);
  },

  apply(theme, save = true) {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
    if (save) {
      try {
        localStorage.setItem('theme', theme);
      } catch (e) { /* almacenamiento no disponible */ }
    }
    this.updateButtonText();
  },

  toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (document.startViewTransition && !reduceMotion) {
      document.startViewTransition(() => this.apply(newTheme));
    } else {
      this.apply(newTheme);
    }
  },

  // El botón muestra el modo AL QUE se cambia, en el idioma actual
  updateButtonText() {
    const themeToggleBtn = document.getElementById('theme-toggle');
    if (!themeToggleBtn) return;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const isEnglish = document.documentElement.lang === 'en';
    if (isDark) {
      themeToggleBtn.textContent = isEnglish ? 'Light' : 'Claro';
    } else {
      themeToggleBtn.textContent = isEnglish ? 'Dark' : 'Oscuro';
    }
  }
};

window.Theme = Theme;

// El tema se aplica en cuanto carga el script (antes que el panel de bienvenida)
Theme.setInitialTheme();

// El botón se enlaza cuando el DOM está listo
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => Theme.init());
} else {
  Theme.init();
}
