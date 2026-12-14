(function () {
  var STORAGE_KEY = 'maydolong_theme';
  var THEMES = [
    { id: 'civic-navy',     group: 'LGU Palettes',      name: 'Civic Navy Blue (Current)', brand: '#1B4F72', hover: '#1E8449', accent: 'transparent', soft: '#f4f6f8' },
    { id: 'royal-blue',     group: 'LGU Palettes',      name: 'Royal Deep Blue',           brand: '#0038A8', hover: '#1B4F72', accent: '#F1C40F',     soft: '#f2f5fb' },
    { id: 'forest-green',   group: 'LGU Palettes',      name: 'Maydolong Forest Green',    brand: '#1E8449', hover: '#145A32', accent: '#F1C40F',     soft: '#f2f8f4' },
    { id: 'verdant-green',  group: 'LGU Palettes',      name: 'Verdant Canopy Green',      brand: '#2E7D32', hover: '#1B5E20', accent: '#D4AC0D',     soft: '#f3f8f3' },
    { id: 'deep-pine',      group: 'LGU Palettes',      name: 'Deep Pine & Gold',          brand: '#145A32', hover: '#1E8449', accent: '#D4AC0D',     soft: '#f1f7f4' },
    { id: 'navy-gold',      group: 'LGU Palettes',      name: 'Civic Navy & Gold',         brand: '#1B4F72', hover: '#0038A8', accent: '#F1C40F',     soft: '#f4f6f8' },
    { id: 'canva-ocean',    group: 'Canva & Aesthetic', name: 'Canva Ocean & Saffron',     brand: '#264653', hover: '#2A9D8F', accent: '#E9C46A',     soft: '#f2f6f7' },
    { id: 'canva-teal',     group: 'Canva & Aesthetic', name: 'Canva Coastal Teal',        brand: '#006D77', hover: '#0E9594', accent: '#E29578',     soft: '#f1f7f8' },
    { id: 'canva-sage',     group: 'Canva & Aesthetic', name: 'Canva Sage & Sand',         brand: '#3D5A45', hover: '#2B4232', accent: '#D4A373',     soft: '#f4f6f4' },
    { id: 'canva-indigo',   group: 'Canva & Aesthetic', name: 'Canva Midnight & Amber',    brand: '#1D3557', hover: '#457B9D', accent: '#F4A261',     soft: '#f2f5f9' },
    { id: 'canva-emerald',  group: 'Canva & Aesthetic', name: 'Canva Royal Emerald',       brand: '#0F5132', hover: '#198754', accent: '#F1C40F',     soft: '#f1f7f4' },
    { id: 'canva-terracotta', group: 'Canva & Aesthetic', name: 'Canva Earth & Amber',     brand: '#7F4F24', hover: '#582F0E', accent: '#DDA15E',     soft: '#f8f5f1' },
    { id: 'aes-nordic',     group: 'Canva & Aesthetic', name: 'Aesthetic Nordic Slate',    brand: '#2C3E50', hover: '#1ABC9C', accent: '#1ABC9C',     soft: '#f3f5f7' },
    { id: 'aes-plum',       group: 'Canva & Aesthetic', name: 'Aesthetic Twilight Plum',   brand: '#4A3F6B', hover: '#6B5B95', accent: '#F4A261',     soft: '#f5f4f8' }
  ];

  function getTheme(id) {
    for (var i = 0; i < THEMES.length; i++) {
      if (THEMES[i].id === id) return THEMES[i];
    }
    return THEMES[0];
  }

  function applyTheme(id, persist) {
    var t = getTheme(id);
    var root = document.documentElement;
    root.style.setProperty('--brand', t.brand);
    root.style.setProperty('--brand-hover', t.hover);
    root.style.setProperty('--brand-accent', t.accent);
    root.style.setProperty('--brand-soft', t.soft);

     
    var styleEl = document.getElementById('maydolong-theme-css');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'maydolong-theme-css';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      '[style*="color:#1B4F72"], [style*="color: #1B4F72"] { color: ' + t.brand + ' !important; }\n' +
      '[style*="background:#1B4F72"], [style*="background: #1B4F72"], [style*="background-color:#1B4F72"], [style*="background-color: #1B4F72"] { background: ' + t.brand + ' !important; }\n' +
      '[style*="border-color:#1B4F72"], [style*="border-color: #1B4F72"], [style*="border-left:4px solid #1B4F72"], [style*="border-left: 4px solid #1B4F72"], [style*="border-bottom:2px solid #1B4F72"], [style*="border-bottom: 2px solid #1B4F72"] { border-color: ' + t.brand + ' !important; }\n' +
      '[style*="color:#1E8449"], [style*="color: #1E8449"] { color: ' + t.hover + ' !important; }\n' +
      '[style*="background:#1E8449"], [style*="background: #1E8449"] { background: ' + t.hover + ' !important; }\n' +
      '.container-banner { box-shadow: inset 0 -3px 0 ' + (t.accent === 'transparent' ? 'transparent' : t.accent) + '; }\n';

    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, t.id); } catch (e) {}
    }
    updateActiveUI(t.id);
  }

  function updateActiveUI(activeId) {
    var items = document.querySelectorAll('#theme-switcher-panel .ts-opt');
    for (var i = 0; i < items.length; i++) {
      var isMatch = items[i].getAttribute('data-theme') === activeId;
      items[i].classList.toggle('ts-active', isMatch);
      items[i].setAttribute('aria-checked', isMatch ? 'true' : 'false');
    }
  }

  function resolveInitialTheme() {
    try {
      var params = new URLSearchParams(window.location.search);
      var q = params.get('theme');
      if (q) return q;
    } catch (e) {}
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return saved;
    } catch (e) {}
    return 'civic-navy';
  }

  function injectWidget() {
    var css = document.createElement('style');
    css.id = 'theme-switcher-widget-css';
    css.textContent =
      '#theme-switcher-wrap { position: fixed; right: 18px; bottom: 18px; z-index: 99999; font-family: "Roboto", Helvetica, Arial, sans-serif; }\n' +
      '#theme-switcher-btn { display: inline-flex; align-items: center; gap: 8px; padding: 10px 14px; border-radius: 999px; border: 2px solid #fff; background: var(--brand, #1B4F72); color: #fff; font-size: 13px; font-weight: 700; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,0.25); line-height: 1; }\n' +
      '#theme-switcher-btn:hover { background: var(--brand-hover, #1E8449); }\n' +
      '#theme-switcher-btn .ts-dot { width: 12px; height: 12px; border-radius: 50%; background: var(--brand-accent, transparent); border: 2px solid #fff; display: inline-block; box-sizing: border-box; }\n' +
      '#theme-switcher-panel { display: none; position: absolute; right: 0; bottom: 48px; width: 268px; max-height: 70vh; overflow-y: auto; background: #fff; border: 1px solid #d5dbe0; border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,0.18); padding: 10px; color: #222; }\n' +
      '#theme-switcher-panel.ts-open { display: block; }\n' +
      '#theme-switcher-panel .ts-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #444; padding: 2px 4px 8px; border-bottom: 1px solid #eceff2; margin-bottom: 6px; }\n' +
      '#theme-switcher-panel .ts-group { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: #777; padding: 6px 6px 3px; }\n' +
      '#theme-switcher-panel .ts-reset { background: none; border: none; color: var(--brand, #1B4F72); font-size: 11px; font-weight: 700; cursor: pointer; padding: 2px 4px; }\n' +
      '#theme-switcher-panel .ts-opt { display: flex; align-items: center; gap: 9px; width: 100%; text-align: left; background: #fff; border: 1px solid transparent; border-radius: 5px; padding: 7px 8px; font-size: 12.5px; color: #222; cursor: pointer; margin-bottom: 2px; }\n' +
      '#theme-switcher-panel .ts-opt:hover { background: #f4f6f8; }\n' +
      '#theme-switcher-panel .ts-opt.ts-active { background: #eef3f7; border-color: #cbd5e0; font-weight: 700; }\n' +
      '#theme-switcher-panel .ts-swatch { width: 18px; height: 18px; border-radius: 4px; flex-shrink: 0; display: inline-flex; align-items: flex-end; justify-content: flex-end; overflow: hidden; border: 1px solid rgba(0,0,0,.15); }\n' +
      '#theme-switcher-panel .ts-swatch-acc { width: 7px; height: 7px; display: block; }\n' +
      '#theme-switcher-panel .ts-check { margin-left: auto; font-size: 12px; color: var(--brand, #1B4F72); opacity: 0; }\n' +
      '#theme-switcher-panel .ts-opt.ts-active .ts-check { opacity: 1; }\n' +
      '@media print { #theme-switcher-wrap { display: none !important; } }\n';
    document.head.appendChild(css);

    var wrap = document.createElement('div');
    wrap.id = 'theme-switcher-wrap';

    var panel = document.createElement('div');
    panel.id = 'theme-switcher-panel';
    panel.setAttribute('role', 'radiogroup');
    panel.setAttribute('aria-label', 'Color Theme Presets');

    var head = document.createElement('div');
    head.className = 'ts-head';
    head.innerHTML = '<span>Color Theme</span><button type="button" class="ts-reset" id="ts-reset-btn">Reset</button>';
    panel.appendChild(head);

    var lastGroup = '';
    for (var i = 0; i < THEMES.length; i++) {
      var t = THEMES[i];
      if (t.group && t.group !== lastGroup) {
        lastGroup = t.group;
        var grp = document.createElement('div');
        grp.className = 'ts-group';
        grp.textContent = t.group;
        panel.appendChild(grp);
      }
      var opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'ts-opt';
      opt.setAttribute('data-theme', t.id);
      opt.setAttribute('role', 'radio');
      opt.setAttribute('aria-checked', 'false');
      var accColor = t.accent === 'transparent' ? t.hover : t.accent;
      opt.innerHTML =
        '<span class="ts-swatch" style="background:' + t.brand + '"><span class="ts-swatch-acc" style="background:' + accColor + '"></span></span>' +
        '<span>' + t.name + '</span>' +
        '<span class="ts-check">&#10003;</span>';
      opt.addEventListener('click', (function (themeId) {
        return function () { applyTheme(themeId, true); };
      })(t.id));
      panel.appendChild(opt);
    }

    var btn = document.createElement('button');
    btn.id = 'theme-switcher-btn';
    btn.type = 'button';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'theme-switcher-panel');
    btn.innerHTML = '<span class="ts-dot"></span><span>Theme</span>';
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = panel.classList.toggle('ts-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    document.addEventListener('click', function (e) {
      if (!wrap.contains(e.target) && panel.classList.contains('ts-open')) {
        panel.classList.remove('ts-open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });

    wrap.appendChild(panel);
    wrap.appendChild(btn);
    document.body.appendChild(wrap);

    var resetBtn = document.getElementById('ts-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        applyTheme('civic-navy', true);
      });
    }
  }

  var initial = resolveInitialTheme();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      injectWidget();
      applyTheme(initial, false);
    });
  } else {
    injectWidget();
    applyTheme(initial, false);
  }
})();
