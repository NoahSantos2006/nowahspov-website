(() => {
  // Fit the complete reference canvas, including text and window chrome.
  // Keeping one scale prevents wide, short screens from cropping the first view.
  const stage = document.querySelector('#desktop');
  const desktopLayout = window.matchMedia('(min-width: 1200px)');
  const fitDesktop = () => {
    if (desktopLayout.matches) {
      const scale = Math.min(stage.clientWidth / 1536, stage.clientHeight / 920);
      stage.style.setProperty('--desktop-scale', String(scale));
    }
    stage.dataset.layoutReady = '';
  };
  new ResizeObserver(fitDesktop).observe(stage);
  desktopLayout.addEventListener('change', fitDesktop);
  fitDesktop();

  const start = document.querySelector('#start-button');
  const menu = document.querySelector('#start-menu');
  const closeMenu = () => {
    menu.hidden = true;
    start.setAttribute('aria-expanded', 'false');
  };
  start.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
    start.setAttribute('aria-expanded', String(!menu.hidden));
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.start-container')) closeMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      closeMenu();
      start.focus();
    }
  });
  menu.addEventListener('click', (event) => {
    if (event.target.closest('a')) closeMenu();
  });
  document.querySelectorAll('[data-window-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const panel = button.closest('.window');
      if (button.dataset.windowAction === 'maximize') {
        const maximized = panel.classList.toggle('is-maximized');
        button.setAttribute(
          'aria-label',
          `${maximized ? 'Restore' : 'Maximize'} ${panel.getAttribute('aria-label') || panel.querySelector('.window-filename').textContent}`,
        );
        button.setAttribute('aria-pressed', String(maximized));
      } else {
        panel.querySelector('video')?.pause();
        panel.hidden = true;
        start.focus({ preventScroll: true });
      }
    });
  });
  document.querySelectorAll('[data-restore-window]').forEach((button) => {
    button.addEventListener('click', () => {
      const panel = document.getElementById(button.dataset.restoreWindow);
      panel.hidden = false;
      document.querySelector('#desktop').scrollIntoView();
      panel.querySelector('button,a')?.focus({ preventScroll: true });
      closeMenu();
    });
  });
  const clock = document.querySelector('#desktop-clock');
  const updateClock = () => {
    const now = new Date();
    clock.dateTime = now.toISOString();
    clock.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };
  updateClock();
  setInterval(updateClock, 30000);
})();
