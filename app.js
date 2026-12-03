const audio   = document.getElementById('audio');
const nameEl  = document.getElementById('name');
const groupEl = document.getElementById('group');
const coverEl = document.getElementById('cover');
const playBtn = document.getElementById('play');
const prevBtn = document.getElementById('prev');
const nextBtn = document.getElementById('next');
const shufBtn = document.getElementById('shuffle');
const status  = document.getElementById('status');
const listEl  = document.getElementById('list');
const countEl = document.getElementById('count');

let stations = [];
let current  = -1;

const FALLBACK_COVER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">' +
  '<rect width="100%" height="100%" fill="#23232f"/>' +
  '<text x="50%" y="52%" font-size="120" text-anchor="middle" fill="#4a4a60" font-family="sans-serif">♫</text></svg>'
);

// ---------- загрузка ----------
async function loadStations() {
  try {
    const res = await fetch('stations.json', { cache: 'no-store' });
    stations = await res.json();
    if (!Array.isArray(stations) || !stations.length) throw new Error('Пусто');
    countEl.textContent = stations.length;
    renderList();
    status.textContent = `${stations.length} станций. Нажмите ▶`;
  } catch (e) {
    status.textContent = 'Не удалось загрузить stations.json';
    console.error(e);
  }
}

function renderList() {
  listEl.innerHTML = '';
  stations.forEach((s, i) => {
    const li = document.createElement('li');
    li.dataset.index = i;
    const img = document.createElement('img');
    img.src = s.logo || FALLBACK_COVER;
    img.alt = '';
    img.onerror = () => { img.src = FALLBACK_COVER; };
    const span = document.createElement('span');
    span.textContent = s.name;
    li.append(img, span);
    li.addEventListener('click', () => playStation(i));
    listEl.appendChild(li);
  });
}

function highlightActive() {
  [...listEl.children].forEach((li, i) => {
    li.classList.toggle('active', i === current);
  });
}

// ---------- воспроизведение ----------
function playStation(i) {
  if (i === current && !audio.paused) return;

  current = i;
  const s = stations[i];

  nameEl.textContent  = s.name;
  groupEl.textContent = s.group || '';
  coverEl.src = s.logo || FALLBACK_COVER;
  coverEl.onerror = () => { coverEl.src = FALLBACK_COVER; };

  highlightActive();

  audio.pause();
  audio.src = s.url;
  audio.load();

  audio.play()
    .then(() => { status.textContent = 'Играет: ' + s.name; playBtn.textContent = '⏸'; })
    .catch(err => {
      console.warn('Не удалось запустить поток:', err);
      status.textContent = 'Поток недоступен, пробуем следующую станцию…';
      playBtn.textContent = '▶';
      setTimeout(nextStation, 1200);
    });
}

function nextStation() {
  if (!stations.length) return;
  playStation((current + 1) % stations.length);
}

function prevStation() {
  if (!stations.length) return;
  playStation((current - 1 + stations.length) % stations.length);
}

function randomStation() {
  if (!stations.length) return;
  if (stations.length === 1) return playStation(0);
  let r;
  do { r = Math.floor(Math.random() * stations.length); } while (r === current);
  playStation(r);
}

// ---------- обработчики ----------
playBtn.addEventListener('click', () => {
  if (!stations.length) return;
  if (audio.paused) {
    if (current === -1) randomStation();
    else { audio.play().then(() => playBtn.textContent = '⏸')
                       .catch(() => status.textContent = 'Поток недоступен'); }
  } else {
    audio.pause();
    playBtn.textContent = '▶';
    status.textContent = 'Пауза';
  }
});

nextBtn.addEventListener('click', nextStation);
prevBtn.addEventListener('click', prevStation);
shufBtn.addEventListener('click', randomStation);

audio.addEventListener('playing', () => {
  playBtn.textContent = '⏸';
  status.textContent = 'Играет: ' + (stations[current]?.name || '');
});

audio.addEventListener('pause', () => {
  playBtn.textContent = '▶';
});

audio.addEventListener('error', () => {
  console.warn('Ошибка потока:', audio.src);
  status.textContent = 'Ошибка потока, следующая…';
  setTimeout(nextStation, 1000);
});

document.addEventListener('keydown', e => {
  if (e.code === 'Space')        { e.preventDefault(); playBtn.click(); }
  if (e.code === 'ArrowRight')   nextBtn.click();
  if (e.code === 'ArrowLeft')    prevBtn.click();
});

loadStations();