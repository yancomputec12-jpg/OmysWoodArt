// Panel de bienvenida (esquina superior, no bloquea la página) y música de fondo
import { t, setLang, getLang, applyLanguage } from './i18n.js';

const MUSIC_SRC = 'mp3/waveloom-no-copyright-jazz-elegant-525518.mp3';
let bgAudio = null;
let bgIsPlaying = false;

function storageGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* no disponible */ }
}

// Íconos del botón de música (barra de arriba). SVG estático, sin datos de usuario.
const ICON_SOUND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>';
const ICON_MUTED = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>';

const Music = {
  control: () => document.getElementById('music-control'),
  button: () => document.getElementById('music-toggle'),

  // state: 'on' (sonando) | 'off' (en pausa) | 'activate' (falta un toque para sonar)
  setButton(state) {
    const btn = this.button();
    if (!btn) return;
    btn.innerHTML = state === 'on' ? ICON_SOUND : ICON_MUTED;
    btn.classList.toggle('is-on', state === 'on');
    btn.classList.toggle('needs-start', state === 'activate');
    btn.setAttribute('aria-pressed', state === 'on' ? 'true' : 'false');
    const label = t(state === 'on' ? 'music.on' : state === 'off' ? 'music.off' : 'music.activate');
    btn.setAttribute('aria-label', label);
    btn.title = label;
  },

  ensureAudio() {
    if (!bgAudio) {
      bgAudio = new Audio(MUSIC_SRC);
      bgAudio.loop = true;
      bgAudio.volume = 0.3;
      bgAudio.preload = 'auto';
    }
    return bgAudio;
  },

  show(visible) {
    const control = this.control();
    if (control) control.style.display = visible ? 'inline-flex' : 'none';
  },

  updateLabel() {
    if (bgIsPlaying) this.setButton('on');
    else if (bgAudio) this.setButton('off');
    else this.setButton('activate'); // aún no ha sonado: el navegador exige un toque
  },

  play() {
    this.ensureAudio().play().then(() => {
      bgIsPlaying = true;
      this.updateLabel();
    }).catch(error => {
      console.warn('Autoplay blocked:', error);
      bgIsPlaying = false;
      this.setButton('activate');
    });
  },

  pause() {
    if (bgAudio) bgAudio.pause();
    bgIsPlaying = false;
    this.updateLabel();
  },

  bind() {
    const btn = this.button();
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (bgIsPlaying) this.pause();
      else this.play();
    });
    // Al cambiar de idioma, traducir la descripción del botón
    document.addEventListener('langchange', () => this.updateLabel());
  }
};

const VALID = {
  theme: ['light', 'dark'],
  lang: ['es', 'en'],
  music: ['yes', 'no']
};

const Welcome = {
  init() {
    setLang(storageGet('lang') || 'es');
    applyLanguage();
    Music.bind();

    // Si la música estaba activada, mostrar el control (requiere un clic para sonar)
    if (storageGet('music') === 'yes') {
      Music.show(true);
      Music.updateLabel();
    }

    const panel = document.getElementById('welcome-modal');
    if (!panel) return;
    this.bindEvents(panel);

    // Panel discreto en la esquina superior: la página sigue visible y usable detrás.
    // Se muestra en cada visita (su botón también permite iniciar la música).
    panel.show();
  },

  bindEvents(panel) {
    const continueBtn = document.getElementById('welcome-continue');
    const closeBtn = document.getElementById('welcome-close');

    // Preseleccionado: el tema y el idioma actuales, y la música si ya se eligió antes
    const pick = (type, value) => (VALID[type].includes(value) ? value : null);
    const selections = {
      theme: pick('theme', document.documentElement.getAttribute('data-theme')),
      lang: pick('lang', getLang()),
      music: pick('music', storageGet('music'))
    };

    const mark = (type) => {
      panel.querySelectorAll(`.welcome-opt[data-${type}]`).forEach(o => {
        const on = o.dataset[type] === selections[type];
        o.classList.toggle('active', on);
        o.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    };
    const update = () => {
      continueBtn.disabled = !(selections.theme && selections.lang && selections.music);
    };

    Object.keys(VALID).forEach(mark);
    update();

    panel.querySelectorAll('.welcome-opt').forEach(opt => {
      opt.addEventListener('click', () => {
        const type = opt.dataset.theme ? 'theme' : opt.dataset.lang ? 'lang' : 'music';
        selections[type] = opt.dataset[type];
        mark(type);
        update();
      });
    });

    closeBtn?.addEventListener('click', () => panel.close());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && panel.open) panel.close();
    });

    continueBtn.addEventListener('click', () => {
      if (!selections.theme || !selections.lang || !selections.music) return;

      storageSet('lang', selections.lang);
      storageSet('music', selections.music);
      storageSet('welcome-completed', 'true');

      if (window.Theme) {
        window.Theme.apply(selections.theme);
      } else {
        storageSet('theme', selections.theme);
        document.documentElement.setAttribute('data-theme', selections.theme);
        document.documentElement.style.colorScheme = selections.theme;
      }

      setLang(selections.lang);
      applyLanguage();

      if (selections.music === 'yes') {
        Music.show(true);
        Music.play(); // dentro del clic del usuario, el navegador lo permite
      } else {
        Music.pause();
        Music.show(false);
      }

      panel.close();
    });
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => Welcome.init());
} else {
  Welcome.init();
}
