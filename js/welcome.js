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

const Music = {
  control: () => document.getElementById('music-control'),
  button: () => document.getElementById('music-toggle'),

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
    if (control) control.style.display = visible ? 'block' : 'none';
  },

  updateLabel() {
    const btn = this.button();
    if (!btn) return;
    if (bgIsPlaying || bgAudio) {
      btn.textContent = t(bgIsPlaying ? 'music.on' : 'music.off');
      btn.style.backgroundColor = '';
      btn.style.color = '';
    } else {
      // Aún no ha sonado (el navegador exige un clic para reproducir audio)
      btn.textContent = t('music.activate');
      btn.style.backgroundColor = 'var(--accent)';
      btn.style.color = 'var(--cream)';
    }
  },

  play() {
    this.ensureAudio().play().then(() => {
      bgIsPlaying = true;
      this.updateLabel();
    }).catch(error => {
      console.warn('Autoplay blocked:', error);
      bgIsPlaying = false;
      const btn = this.button();
      if (btn) {
        btn.textContent = t('music.activate');
        btn.style.backgroundColor = 'var(--accent)';
        btn.style.color = 'var(--cream)';
      }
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
