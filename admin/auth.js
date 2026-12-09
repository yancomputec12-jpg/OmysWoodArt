import supabase, { isConfigured } from '../supabase-client.js';
import AdminOrders from './orders.js';
import AdminProducts from './products.js';
import AdminDelivery from './delivery.js';
import AdminBrand from './brand.js';
import AdminLeads from './leads.js';
import AdminCategories from './categories.js';
import AdminTestimonials from './testimonials.js';

const SECTION_MODULES = {
  orders: AdminOrders,
  products: AdminProducts,
  delivery: AdminDelivery,
  brand: AdminBrand,
  leads: AdminLeads,
  categories: AdminCategories,
  testimonials: AdminTestimonials
};

const SECTION_TITLES = {
  orders: 'Pedidos',
  products: 'Productos',
  delivery: 'Municipios y Envío',
  brand: 'Marca e Imágenes',
  leads: 'Cotizaciones',
  categories: 'Categorías',
  testimonials: 'Reseñas'
};

const AdminAuth = {
  loginForm: null,
  loginError: null,
  loginBtn: null,
  emailInput: null,
  passwordInput: null,

  init() {
    this.bindElements();
    this.bindEvents();
    this.setInitialTheme();
    this.checkSession();
  },

  bindElements() {
    this.loginForm = document.getElementById('login-form');
    this.loginError = document.getElementById('login-error');
    this.loginBtn = document.getElementById('login-btn');
    this.emailInput = document.getElementById('login-email');
    this.passwordInput = document.getElementById('login-password');
  },

  bindEvents() {
    if (this.loginForm) {
      this.loginForm.addEventListener('submit', (e) => this.handleLogin(e));
    }

    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
      themeToggle.addEventListener('click', () => this.toggleTheme());
    }

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => this.handleLogout());
    }

    document.querySelectorAll('.nav-item[data-section]').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        this.switchSection(e.currentTarget.dataset.section);
      });
    });
  },

  switchSection(section) {
    document.querySelectorAll('.nav-item[data-section]').forEach(item => {
      item.classList.toggle('active', item.dataset.section === section);
    });

    document.querySelectorAll('.admin-section').forEach(sec => {
      sec.style.display = sec.id === `${section}-section` ? 'block' : 'none';
    });

    const titleEl = document.getElementById('admin-title');
    if (titleEl) titleEl.textContent = SECTION_TITLES[section] || 'Admin';

    // Cada módulo enlaza sus eventos una sola vez y recarga sus datos
    const module = SECTION_MODULES[section];
    if (module) module.init();
  },

  async checkSession() {
    if (!isConfigured) {
      this.showLogin();
      this.showError('Supabase no está configurado. Crea config.js a partir de config.example.js.');
      return;
    }

    const { data } = await supabase.auth.getSession();
    const session = data?.session;

    if (session) {
      const isAdmin = await this.checkAdminStatus(session.user.id);
      if (isAdmin) {
        this.showAdminPanel();
      } else {
        await this.signOutAndShowError('Acceso denegado. No eres administrador.');
      }
      return;
    }

    this.showLogin();
  },

  async checkAdminStatus(userId) {
    try {
      const { data, error } = await supabase
        .from('admins')
        .select('id')
        .eq('user_id', userId)
        .eq('active', true)
        .maybeSingle();

      return !error && !!data;
    } catch (error) {
      console.error('Error checking admin status:', error);
      return false;
    }
  },

  async handleLogin(e) {
    e.preventDefault();

    const email = this.emailInput.value.trim();
    const password = this.passwordInput.value; // las contraseñas no se recortan

    if (!email || !password) {
      this.showError('Por favor ingresa correo y contraseña');
      return;
    }

    this.setLoading(true);
    this.hideError();

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      if (data.user) {
        const isAdmin = await this.checkAdminStatus(data.user.id);
        if (isAdmin) {
          this.passwordInput.value = '';
          this.showAdminPanel();
        } else {
          await supabase.auth.signOut();
          this.showError('Acceso denegado. No eres administrador.');
        }
      }
    } catch (error) {
      this.showError(this.getErrorMessage(error.message));
    } finally {
      this.setLoading(false);
    }
  },

  async handleLogout() {
    AdminOrders.stop();
    await supabase.auth.signOut();
    this.showLogin();
  },

  async signOutAndShowError(message) {
    await supabase.auth.signOut();
    this.showLogin();
    this.showError(message);
  },

  showLogin() {
    const loginContainer = document.getElementById('login-container');
    const adminPanel = document.getElementById('admin-panel');
    const bottomNav = document.getElementById('bottom-nav');

    if (loginContainer) loginContainer.style.display = 'flex';
    if (adminPanel) adminPanel.style.display = 'none';
    if (bottomNav) bottomNav.style.display = 'none';
  },

  showAdminPanel() {
    const loginContainer = document.getElementById('login-container');
    const adminPanel = document.getElementById('admin-panel');
    const bottomNav = document.getElementById('bottom-nav');

    this.hideError();
    if (loginContainer) loginContainer.style.display = 'none';
    if (adminPanel) adminPanel.style.display = 'block';
    if (bottomNav) bottomNav.style.display = 'flex';

    this.switchSection('orders');
  },

  showError(message) {
    if (this.loginError) {
      this.loginError.textContent = message;
      this.loginError.style.display = 'block';
    }
  },

  hideError() {
    if (this.loginError) {
      this.loginError.style.display = 'none';
    }
  },

  setLoading(loading) {
    if (this.loginBtn) {
      this.loginBtn.disabled = loading;
      this.loginBtn.textContent = loading ? 'Entrando...' : 'Entrar';
    }
    if (this.emailInput) this.emailInput.disabled = loading;
    if (this.passwordInput) this.passwordInput.disabled = loading;
  },

  getErrorMessage(error) {
    const messages = {
      'Invalid login credentials': 'Correo o contraseña incorrectos',
      'Email not confirmed': 'Confirma tu correo electrónico',
      'Too many requests': 'Demasiados intentos. Intenta más tarde',
      'User not found': 'Usuario no encontrado'
    };
    return messages[error] || 'Error al iniciar sesión';
  },

  getSavedTheme() {
    try {
      return localStorage.getItem('theme');
    } catch (e) {
      return null;
    }
  },

  setInitialTheme() {
    const savedTheme = this.getSavedTheme();
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = savedTheme === 'dark' || savedTheme === 'light'
      ? savedTheme
      : (prefersDark ? 'dark' : 'light');
    this.applyTheme(theme);
  },

  applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
    this.updateThemeButton();
  },

  toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    this.applyTheme(newTheme);
    try {
      localStorage.setItem('theme', newTheme);
    } catch (e) { /* almacenamiento no disponible */ }
  },

  updateThemeButton() {
    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
      const theme = document.documentElement.getAttribute('data-theme');
      themeToggle.textContent = theme === 'dark' ? '🌞' : '🌙';
      themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    }
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => AdminAuth.init());
} else {
  AdminAuth.init();
}

window.AdminAuth = AdminAuth;
