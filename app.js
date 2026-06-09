const API_KEY = 'abefb092deaf28da48c3b792f8ccc770';
const BASE_URL = 'https://api.themoviedb.org/3';
const IMG_BASE = 'https://image.tmdb.org/t/p/';

// ─── Generate last 12 months list ────────────────────────────────────────────
function getLast12Months() {
  const months = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      label: `${d.getFullYear()}년 ${d.getMonth() + 1}월${i === 0 ? ' (현재)' : ''}`,
    });
  }
  return months;
}

// ─── Build date filter dropdown ───────────────────────────────────────────────
function initDateFilter(onChangeCallback) {
  const select = document.getElementById('dateSelect');
  const months = getLast12Months();

  months.forEach(({ year, month, label }) => {
    const opt = document.createElement('option');
    opt.value = `${year}-${String(month).padStart(2, '0')}`;
    opt.textContent = label;
    select.appendChild(opt);
  });

  select.addEventListener('change', () => {
    const [y, m] = select.value.split('-').map(Number);
    onChangeCallback(y, m);
  });

  // return current year/month
  return { year: months[0].year, month: months[0].month };
}

// ─── Fetch now playing (current month) ───────────────────────────────────────
async function fetchNowPlaying() {
  const pages = await Promise.all(
    [1, 2].map(page =>
      fetch(`${BASE_URL}/movie/now_playing?api_key=${API_KEY}&language=ko-KR&region=KR&page=${page}`)
        .then(r => r.ok ? r.json() : { results: [] })
        .then(d => d.results || [])
    )
  );
  return pages.flat();
}

// ─── Fetch movies by specific month (past months) ────────────────────────────
async function fetchMoviesByMonth(year, month) {
  const pad = n => String(n).padStart(2, '0');
  const firstDay = `${year}-${pad(month)}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const lastDayStr = `${year}-${pad(month)}-${pad(lastDay)}`;

  const pages = await Promise.all(
    [1, 2].map(page =>
      fetch(
        `${BASE_URL}/discover/movie?api_key=${API_KEY}` +
        `&language=ko-KR&region=KR` +
        `&primary_release_date.gte=${firstDay}` +
        `&primary_release_date.lte=${lastDayStr}` +
        `&sort_by=popularity.desc` +
        `&page=${page}`
      )
        .then(r => r.ok ? r.json() : { results: [] })
        .then(d => d.results || [])
    )
  );
  return pages.flat();
}

// ─── Fetch genre list ─────────────────────────────────────────────────────────
async function fetchGenres() {
  const res = await fetch(`${BASE_URL}/genre/movie/list?api_key=${API_KEY}&language=ko-KR`);
  const data = await res.json();
  const map = {};
  (data.genres || []).forEach(g => { map[g.id] = g.name; });
  return map;
}

// ─── Sort movies by rating (desc), then by vote count as tiebreaker ───────────
function sortByRating(movies) {
  return [...movies].sort((a, b) => {
    if (b.vote_average !== a.vote_average) return b.vote_average - a.vote_average;
    return b.vote_count - a.vote_count;
  });
}

// ─── Star string helper ───────────────────────────────────────────────────────
function starsFrom(vote) {
  const filled = Math.round(vote / 2);
  return '★'.repeat(filled) + '☆'.repeat(5 - filled);
}

// ─── Render hero banner ───────────────────────────────────────────────────────
function renderHero(movie, genreMap) {
  const hero = document.getElementById('hero');
  const content = document.getElementById('heroContent');

  if (movie.backdrop_path) {
    hero.style.backgroundImage = `url(${IMG_BASE}original${movie.backdrop_path})`;
  }

  const genres = (movie.genre_ids || [])
    .slice(0, 3)
    .map(id => genreMap[id])
    .filter(Boolean)
    .map(name => `<span>${name}</span>`)
    .join('');

  const overview = movie.overview || '줄거리 정보가 없습니다.';
  const rating = (movie.vote_average || 0).toFixed(1);
  const release = (movie.release_date || '').slice(0, 4);

  content.innerHTML = `
    <div class="hero__genre">${genres}</div>
    <h2 class="hero__title">${movie.title}</h2>
    <p class="hero__meta">
      <span class="star">★</span>
      <strong>${rating}</strong>
      <span>·</span>
      <span>${release}</span>
    </p>
    <p class="hero__overview">${overview}</p>
    <div class="hero__actions">
      <button class="btn btn--primary" id="heroDetailBtn">
        ▶ 자세히 보기
      </button>
    </div>
  `;

  document.getElementById('heroDetailBtn').addEventListener('click', () => {
    openModal(movie, genreMap);
  });
}

// ─── Render hero skeleton ─────────────────────────────────────────────────────
function renderHeroSkeleton() {
  const hero = document.getElementById('hero');
  const content = document.getElementById('heroContent');
  hero.style.backgroundImage = '';
  content.innerHTML = `
    <div class="hero__skeleton">
      <div class="skeleton skeleton--title"></div>
      <div class="skeleton skeleton--text"></div>
      <div class="skeleton skeleton--btn"></div>
    </div>
  `;
}

// ─── Render grid skeleton ─────────────────────────────────────────────────────
function renderGridSkeleton() {
  const grid = document.getElementById('movieGrid');
  grid.innerHTML = Array.from({ length: 6 }, () => `
    <div class="card card--skeleton" aria-hidden="true">
      <div class="card__poster skeleton"></div>
      <div class="card__info">
        <div class="skeleton skeleton--line"></div>
      </div>
    </div>
  `).join('');
}

// ─── Render movie grid ────────────────────────────────────────────────────────
function renderGrid(movies, genreMap) {
  const grid = document.getElementById('movieGrid');
  grid.innerHTML = '';

  movies.forEach(movie => {
    const posterSrc = movie.poster_path
      ? `${IMG_BASE}w342${movie.poster_path}`
      : 'https://placehold.co/342x513/1f1f1f/555?text=No+Image';

    const rating = (movie.vote_average || 0).toFixed(1);
    const year = (movie.release_date || '').slice(0, 4);

    const card = document.createElement('article');
    card.className = 'card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', movie.title);
    card.innerHTML = `
      <img
        class="card__poster"
        src="${posterSrc}"
        alt="${movie.title} 포스터"
        loading="lazy"
      />
      <div class="card__hover-overlay">
        <span class="card__hover-title">${movie.title}</span>
      </div>
      <div class="card__info">
        <p class="card__title">${movie.title}</p>
        <p class="card__rating">
          <span class="star">★</span>${rating}
          <span style="margin-left:4px;color:#666">·</span>
          <span style="margin-left:4px">${year}</span>
        </p>
      </div>
    `;

    card.addEventListener('click', () => openModal(movie, genreMap));
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') openModal(movie, genreMap);
    });

    grid.appendChild(card);
  });
}

// ─── Update section title & count ─────────────────────────────────────────────
function updateSectionMeta(year, month, count) {
  const now = new Date();
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;
  const titleEl = document.getElementById('sectionTitle');
  const countEl = document.getElementById('sectionCount');

  titleEl.textContent = isCurrentMonth
    ? '현재 상영 중인 영화'
    : `${year}년 ${month}월 개봉 영화`;
  countEl.textContent = count ? `${count}편 · 평점순` : '';
}

// ─── Modal ────────────────────────────────────────────────────────────────────
function openModal(movie, genreMap) {
  const backdrop = document.getElementById('modalBackdrop');
  const modalBg = document.getElementById('modalBg');
  const poster = document.getElementById('modalPoster');
  const title = document.getElementById('modalTitle');
  const meta = document.getElementById('modalMeta');
  const ratingEl = document.getElementById('modalRating');
  const overview = document.getElementById('modalOverview');

  if (movie.backdrop_path) {
    modalBg.style.backgroundImage = `url(${IMG_BASE}w780${movie.backdrop_path})`;
  } else {
    modalBg.style.backgroundImage = 'none';
    modalBg.style.background = '#1f1f1f';
  }

  poster.src = movie.poster_path
    ? `${IMG_BASE}w342${movie.poster_path}`
    : 'https://placehold.co/342x513/1f1f1f/555?text=No+Image';
  poster.alt = `${movie.title} 포스터`;

  title.textContent = movie.title;

  const genres = (movie.genre_ids || [])
    .map(id => genreMap[id])
    .filter(Boolean)
    .join(' / ');

  const release = movie.release_date || '미정';
  const lang = movie.original_language?.toUpperCase() || '-';

  meta.innerHTML = `
    <span>📅 ${release}</span>
    <span>🌐 ${lang}</span>
    ${genres ? `<span>🎬 ${genres}</span>` : ''}
  `;

  const score = (movie.vote_average || 0).toFixed(1);
  const count = (movie.vote_count || 0).toLocaleString();
  ratingEl.innerHTML = `
    <span class="stars">${starsFrom(movie.vote_average || 0)}</span>
    <span class="score">${score}</span>
    <span class="count">(${count}명 평가)</span>
  `;

  overview.textContent = movie.overview || '줄거리 정보가 없습니다.';

  backdrop.setAttribute('aria-hidden', 'false');
  backdrop.classList.add('active');
  document.body.style.overflow = 'hidden';
  document.getElementById('modalClose').focus();
}

function closeModal() {
  const backdrop = document.getElementById('modalBackdrop');
  backdrop.classList.remove('active');
  backdrop.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

// ─── Header scroll effect ─────────────────────────────────────────────────────
function initScrollHeader() {
  const header = document.querySelector('.header');
  window.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', window.scrollY > 60);
  }, { passive: true });
}

// ─── Modal close events ───────────────────────────────────────────────────────
function initModalEvents() {
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('modalBackdrop').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });
}

// ─── Load and render movies for a given year/month ────────────────────────────
async function loadMovies(year, month, genreMap) {
  renderHeroSkeleton();
  renderGridSkeleton();
  updateSectionMeta(year, month, 0);

  try {
    const now = new Date();
    const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;

    const rawMovies = isCurrentMonth
      ? await fetchNowPlaying()
      : await fetchMoviesByMonth(year, month);

    // deduplicate by id
    const seen = new Set();
    const unique = rawMovies.filter(m => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });

    const movies = sortByRating(unique);

    updateSectionMeta(year, month, movies.length);

    if (!movies.length) {
      document.getElementById('heroContent').innerHTML =
        '<p style="color:#999;font-size:1rem;">해당 월의 영화 정보를 찾을 수 없습니다.</p>';
      document.getElementById('movieGrid').innerHTML =
        '<p style="color:#999;grid-column:1/-1;padding:40px 0;text-align:center">등록된 영화가 없습니다.</p>';
      return;
    }

    const heroMovie = movies.find(m => m.backdrop_path) || movies[0];
    renderHero(heroMovie, genreMap);
    renderGrid(movies, genreMap);

    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    console.error('영화 데이터 로드 실패:', err);
    document.getElementById('heroContent').innerHTML =
      '<p style="color:#e50914;font-size:1.1rem;">데이터를 불러오는 중 오류가 발생했습니다.</p>';
    document.getElementById('movieGrid').innerHTML =
      '<p style="color:#999;grid-column:1/-1;padding:40px 0;text-align:center">잠시 후 다시 시도해 주세요.</p>';
  }
}

// ─── Bootstrap ───────────────────────────────────────────────────────────────
async function init() {
  initScrollHeader();
  initModalEvents();

  const genreMap = await fetchGenres().catch(() => ({}));

  const { year, month } = initDateFilter((y, m) => loadMovies(y, m, genreMap));

  loadMovies(year, month, genreMap);
}

document.addEventListener('DOMContentLoaded', init);
