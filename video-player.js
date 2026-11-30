(() => {
  const library = window.NOWAHSPOV_VIDEOS || { hero: [], homeMovies: [] };
  const featured = (library.hero || []).slice(0, 5);
  const hero = document.querySelector('#hero-video');
  const chapters = document.querySelector('#chapters');
  const previous = document.querySelector('#previous');
  const next = document.querySelector('#next');
  const title = document.querySelector('#hero-video-title');
  const counter = document.querySelector('#counter');
  const status = document.querySelector('#hero-video-status');
  let index = 0;

  const time = (seconds) => {
    const total = Math.max(0, Math.floor(seconds));
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  };

  function wirePlayer(video, error) {
    video.addEventListener('play', () => {
      document.querySelectorAll('video').forEach((other) => {
        if (other !== video) other.pause();
      });
      error.hidden = true;
    });
    video.addEventListener('loadeddata', () => {
      error.hidden = true;
    });
    video.addEventListener('error', () => {
      error.hidden = false;
    });
  }

  wirePlayer(hero, document.querySelector('#hero-video-error'));
  const playButton = document.querySelector('#hero-play');
  const seek = document.querySelector('#hero-seek');
  const elapsed = document.querySelector('#elapsed');
  const duration = document.querySelector('#duration');
  const syncPlayback = () => {
    const playing = !hero.paused;
    playButton.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} featured video`);
    playButton.querySelector('use').setAttribute('href', `#i-${playing ? 'pause' : 'play'}`);
    document.querySelector('.hero-viewer').classList.toggle('is-playing', playing);
    elapsed.textContent = time(hero.currentTime).padStart(5, '0');
    const length = Number.isFinite(hero.duration) ? hero.duration : 0;
    duration.textContent = time(length).padStart(5, '0');
    seek.disabled = !length;
    seek.value = length ? Math.round((hero.currentTime / length) * 1000) : 0;
    seek.setAttribute('aria-valuetext', `${time(hero.currentTime)} of ${time(length)}`);
  };
  playButton.addEventListener('click', async () => {
    if (!hero.paused) {
      hero.pause();
      return;
    }
    try {
      await hero.play();
    } catch {
      document.querySelector('#hero-video-error').hidden = false;
    }
  });
  seek.addEventListener('input', () => {
    if (Number.isFinite(hero.duration))
      hero.currentTime = (Number(seek.value) / 1000) * hero.duration;
  });
  ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'durationchange', 'emptied'].forEach(
    (event) => hero.addEventListener(event, syncPlayback),
  );
  document.querySelector('#hero-fullscreen').addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (hero.requestFullscreen) await hero.requestFullscreen();
      else if (hero.webkitEnterFullscreen) hero.webkitEnterFullscreen();
    } catch {
      document.querySelector('#hero-video-status').textContent =
        'Fullscreen is unavailable in this browser.';
    }
  });
  hero.addEventListener('fullscreenchange', () => {
    hero.controls = !!document.fullscreenElement;
  });
  if (featured.length) {
    hero.controls = false;
    document.querySelector('#hero-controls').hidden = false;
  }
  syncPlayback();
  // Decode a frame from the video itself, including on browsers that leave time zero blank.
  hero.addEventListener('loadedmetadata', () => {
    if (
      hero.paused &&
      hero.currentTime === 0 &&
      Number.isFinite(hero.duration) &&
      hero.duration > 0
    ) {
      hero.currentTime = Math.min(0.01, hero.duration / 2);
    }
  });

  function selectFeatured(selected) {
    if (!featured.length) return;
    index = (selected + featured.length) % featured.length;
    const movie = featured[index];
    hero.pause();
    hero.muted = true;
    hero.removeAttribute('poster');
    hero.preload = 'auto';
    hero.src = movie.src;
    hero.setAttribute('aria-label', `Featured video: ${movie.title}`);
    hero.load();
    title.textContent = movie.filename || `${movie.title}.mov`;
    document.querySelector('.task-button span').textContent = title.textContent;
    counter.textContent = `${String(index + 1).padStart(2, '0')} / ${String(featured.length).padStart(2, '0')}`;
    document.querySelector('#play-state').textContent = 'PLAY';
    status.textContent = `${movie.title} · ${time(movie.duration)}`;
    document.querySelector('#hero-video-error').hidden = true;
    [...chapters.children].forEach((button, i) =>
      button.setAttribute('aria-pressed', String(i === index)),
    );
  }

  featured.forEach((movie, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chapter';
    button.setAttribute('aria-label', `Select featured video ${i + 1}: ${movie.title}`);
    button.setAttribute('aria-pressed', 'false');
    const image = document.createElement('img');
    image.src = movie.poster;
    image.alt = '';
    image.width = 320;
    image.height = 180;
    image.loading = 'lazy';
    const label = document.createElement('span');
    label.textContent = `${String(i + 1).padStart(2, '0')}. ${movie.title}`;
    button.append(image, label);
    button.addEventListener('click', () => {
      if (i !== index) selectFeatured(i);
    });
    chapters.append(button);
  });
  previous.addEventListener('click', () => selectFeatured(index - 1));
  next.addEventListener('click', () => selectFeatured(index + 1));
  previous.disabled = next.disabled = featured.length < 2;
  chapters.hidden = featured.length < 2;
  if (featured.length) selectFeatured(0);
  else {
    hero.hidden = true;
    document.querySelector('.hero-viewer .tape').hidden = true;
    document.querySelector('.hero-viewer .transport').hidden = true;
    status.textContent = 'Featured films are on their way.';
  }

  const grid = document.querySelector('#movie-grid');
  const more = document.querySelector('#movies-load-more');
  const movies = library.homeMovies || [];
  const batchSize = 6;
  let shown = 0;

  const screen = document.querySelector('#movie-screen');
  const player = document.createElement('video');
  player.controls = true;
  player.playsInline = true;
  player.preload = 'metadata';
  const error = document.createElement('p');
  error.className = 'video-error';
  error.hidden = true;
  error.setAttribute('role', 'status');
  error.textContent = 'This film couldn’t load. Please refresh and try again.';
  const caption = document.createElement('div');
  caption.className = 'movie-caption';
  const heading = document.createElement('h3');
  const details = document.createElement('span');
  caption.append(heading, details);
  screen.append(player, error, caption);
  wirePlayer(player, error);
  let selectedMovie = -1;

  function selectMovie(i) {
    if (i === selectedMovie) return;
    selectedMovie = i;
    const movie = movies[i];
    player.pause();
    error.hidden = true;
    player.poster = movie.poster;
    player.src = movie.src;
    player.setAttribute('aria-label', 'Home movie: ' + movie.title);
    player.load();
    heading.textContent = movie.filename || movie.title;
    details.textContent = 'HOME MOVIE / ' + time(movie.duration);
    [...grid.children].forEach((button, j) => {
      button.setAttribute('aria-pressed', String(j === i));
      button.querySelector('.movie-choice-details').textContent =
        time(movies[j].duration) + ' · ' + (j === i ? 'NOW SELECTED' : 'SELECT FILM');
    });
  }

  function appendMovies() {
    movies.slice(shown, shown + batchSize).forEach((movie, offset) => {
      const i = shown + offset;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'movie-choice';
      button.setAttribute('aria-pressed', String(i === selectedMovie));
      button.setAttribute('aria-controls', 'movie-screen');
      const thumbnail = document.createElement('img');
      thumbnail.src = movie.poster;
      thumbnail.alt = '';
      thumbnail.width = 68;
      thumbnail.height = 51;
      thumbnail.loading = 'lazy';
      const label = document.createElement('span');
      label.className = 'movie-choice-label';
      const title = document.createElement('span');
      title.className = 'movie-choice-title';
      title.textContent = movie.filename || movie.title;
      const duration = document.createElement('span');
      duration.className = 'movie-choice-details';
      duration.textContent = time(movie.duration) + ' · SELECT FILM';
      label.append(title, duration);
      button.append(thumbnail, label);
      button.addEventListener('click', () => selectMovie(i));
      grid.append(button);
    });
    shown = Math.min(shown + batchSize, movies.length);
    more.hidden = shown >= movies.length;
    more.textContent = 'More home movies (' + Math.min(batchSize, movies.length - shown) + ')';
    document.querySelector('#movie-count').textContent =
      shown + ' / ' + movies.length + ' HOME MOVIES';
    document.querySelector('#movie-list-heading').textContent =
      'ON THE TAPE / ' + String(movies.length).padStart(2, '0');
    document.querySelector('#movies-empty').hidden = movies.length > 0;
    document.querySelector('#home-screening-room').hidden = movies.length === 0;
  }
  more.addEventListener('click', () => {
    const firstNew = shown;
    appendMovies();
    grid.children[firstNew]?.focus();
  });
  appendMovies();
  if (movies.length) selectMovie(0);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) document.querySelectorAll('video').forEach((video) => video.pause());
  });
})();
