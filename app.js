const photos = window.NOWAHSPOV_PHOTOS || [];
let visiblePhotos = [...photos],
  lightboxIndex = 0;
const $ = (selector) => document.querySelector(selector);
$('.filters [data-filter="all"] span').textContent = photos.length;
document.querySelectorAll('[data-photo-id]').forEach((image) => {
  const photo = photos.find((photo) => photo.id === image.dataset.photoId) || photos[0];
  if (photo) {
    image.src = photo.src;
    image.alt = photo.alt;
  } else image.hidden = true;
});
let galleryLimit = 16,
  activeFilter = 'all';
function renderGallery(filter = 'all', reset = true) {
  if (reset) galleryLimit = 16;
  activeFilter = filter;
  visiblePhotos = photos.filter((p) => filter === 'all' || p.category === filter);
  const grid = $('#photo-grid');
  grid.replaceChildren();
  visiblePhotos.slice(0, galleryLimit).forEach((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'photo';
    b.setAttribute('aria-label', `Open photograph: ${p.alt}`);
    const img = document.createElement('img');
    img.src = p.src;
    img.srcset = `${p.thumb} 640w, ${p.src} 1280w`;
    img.sizes = '(max-width:480px) 100vw, (max-width:800px) 50vw, 33vw';
    img.alt = p.alt;
    img.loading = 'lazy';
    img.width = p.width;
    img.height = p.height;
    const caption = document.createElement('span');
    caption.className = 'photo-caption';
    const file = document.createElement('span');
    file.textContent = p.filename;
    const text = document.createElement('span');
    text.textContent = { places: 'places', people: 'people', 'in-between': 'in between' }[
      p.category
    ];
    caption.append(file, text);
    b.append(img, caption);
    b.addEventListener('click', () => {
      lightboxIndex = i;
      showPhoto();
      $('#lightbox').showModal();
    });
    grid.append(b);
  });
  $('#load-more').hidden = galleryLimit >= visiblePhotos.length;
  $('#load-more').textContent =
    `More memories (${Math.min(16, Math.max(0, visiblePhotos.length - galleryLimit))})`;
  $('#gallery-count').textContent =
    `${Math.min(galleryLimit, visiblePhotos.length)} / ${visiblePhotos.length} PHOTOGRAPHS`;
}
function showPhoto() {
  const p = visiblePhotos[lightboxIndex];
  $('#lightbox-image').src = p.full || p.src;
  $('#lightbox-image').alt = p.alt;
  $('#lightbox-caption').textContent =
    `${p.filename} · ${lightboxIndex + 1} / ${visiblePhotos.length}`;
}
function movePhoto(step) {
  lightboxIndex = (lightboxIndex + step + visiblePhotos.length) % visiblePhotos.length;
  showPhoto();
}
document.querySelectorAll('[data-filter]').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-filter]').forEach((x) => {
      x.classList.toggle('active', x === b);
      x.setAttribute('aria-pressed', String(x === b));
    });
    renderGallery(b.dataset.filter);
  }),
);
$('.lightbox-close').addEventListener('click', () => $('#lightbox').close());
$('.lightbox-prev').addEventListener('click', () => movePhoto(-1));
$('.lightbox-next').addEventListener('click', () => movePhoto(1));
$('#lightbox').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') movePhoto(-1);
  if (e.key === 'ArrowRight') movePhoto(1);
});
$('#lightbox').addEventListener('click', (e) => {
  if (e.target === $('#lightbox')) $('#lightbox').close();
});
renderGallery();
$('#load-more').addEventListener('click', () => {
  galleryLimit += 16;
  renderGallery(activeFilter, false);
});
let config = {},
  challengeToken = '',
  challengeWidget = null;
fetch('config.json', { cache: 'no-store' })
  .then((r) => {
    if (!r.ok) throw Error('Configuration unavailable');
    return r.json();
  })
  .then((c) => {
    config = c;
    if (!c.bookingApiUrl || !c.turnstileSiteKey) return;
    window.onChallengeReady = () => {
      challengeWidget = window.turnstile.render('#challenge', {
        sitekey: c.turnstileSiteKey,
        callback: (t) => {
          challengeToken = t;
          $('#submit-button').disabled = false;
        },
        'expired-callback': () => {
          challengeToken = '';
          $('#submit-button').disabled = true;
        },
        'error-callback': () => {
          challengeToken = '';
          $('#submit-button').disabled = true;
          $('#form-status').textContent =
            'Verification could not load. Please refresh and try again.';
        },
      });
    };
    const script = document.createElement('script');
    script.src =
      'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onChallengeReady&render=explicit';
    script.async = true;
    script.onerror = () =>
      ($('#form-status').textContent =
        'Verification could not load. Please refresh and try again.');
    document.head.append(script);
    $('#form-status').textContent = 'Complete the verification to send your inquiry.';
  })
  .catch(() => {
    $('#form-status').textContent = 'Booking is temporarily unavailable. Please try again later.';
  });
const dateInput = document.querySelector('input[name=date]');
const today = new Date();
dateInput.min = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
$('#booking-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!config.bookingApiUrl || !challengeToken) return;
  const button = $('#submit-button');
  button.disabled = true;
  $('#form-status').textContent = 'Sending your request…';
  try {
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const r = await fetch(config.bookingApiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, challengeToken }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw Error('Unable to send');
    e.target.reset();
    $('#form-status').textContent =
      'Request received. I’ll be in touch to discuss availability and pricing.';
  } catch {
    $('#form-status').textContent = 'We couldn’t confirm your request. Please try again.';
  } finally {
    challengeToken = '';
    if (window.turnstile && challengeWidget !== null) window.turnstile.reset(challengeWidget);
  }
});
