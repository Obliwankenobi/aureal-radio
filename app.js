import { NativeAudio } from '@capgo/capacitor-native-audio';

// --- DOM элементы ---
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

// --- Состояние ---
let stations = [];
let current  = -1;
let isPlaying = false; 
let retryCount = 0;         // Счетчик попыток для текущей станции
const MAX_RETRIES = 2;      // Сколько раз пробуем одну станцию, прежде чем переключить

const ASSET_ID = 'current-radio-stream'; // Уникальный ID для нашего потока

const FALLBACK_COVER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">' +
  '<rect width="100%" height="100%" fill="#23232f"/>' +
  '<text x="50%" y="52%" font-size="120" text-anchor="middle" fill="#4a4a60" font-family="sans-serif">♫</text></svg>'
);

// ---------- Инициализация нативного аудио ----------
async function initNativeAudio() {
  try {
    await NativeAudio.configure({
      backgroundPlayback: true,
      showNotification: true,
      focus: true 
    });
    console.log('Native Audio настроен');
  } catch (e) {
    console.error('Ошибка настройки Native Audio:', e);
    status.textContent = 'Ошибка инициализации аудио';
  }
}

// ---------- Загрузка списка станций ----------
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
    li.addEventListener('click', () => {
      clearTimeout(window.retryTimer); // отменяем отложенные попытки при ручном клике
      retryCount = 0;
      playStation(i);
    });
    listEl.appendChild(li);
  });
}

function highlightActive() {
  [...listEl.children].forEach((li, i) => {
    li.classList.toggle('active', i === current);
  });
}

// ---------- Воспроизведение станции (Нативно) ----------
async function playStation(i) {
  // Если кликнули на текущую станцию и она играет — ничего не делаем
  if (i === current && isPlaying && retryCount === 0) return;

  // Если мы переключаемся на новую станцию вручную, сбрасываем счетчик ошибок
  if (i !== current) {
    retryCount = 0;
  }

  current = i;
  const s = stations[i];

  // Обновляем UI
  nameEl.textContent  = s.name;
  groupEl.textContent = s.group || '';
  coverEl.src = s.logo || FALLBACK_COVER;
  coverEl.onerror = () => { coverEl.src = FALLBACK_COVER; };
  highlightActive();
  
  // Показываем, что идет загрузка (или повторная попытка)
  status.textContent = retryCount > 0 
    ? `Повторная попытка (${retryCount}/${MAX_RETRIES}): ${s.name}` 
    : 'Загрузка: ' + s.name;

  try {
    // 1. Останавливаем текущий поток (если есть)
    try {
      await NativeAudio.stop({ assetId: ASSET_ID });
      // Не вызываем unload, чтобы не сбрасывать настройки уведомления
    } catch (e) {
      // Игнорируем, если предыдущего не было
    }

    // 2. Загружаем новый поток
    await NativeAudio.preload({
      assetId: ASSET_ID,
      assetPath: s.url,
      isUrl: true,
      notificationMetadata: {
        title: s.name,
        artist: s.group || 'Live Radio'
      }
    });

    // 3. Запускаем воспроизведение
    await NativeAudio.play({ assetId: ASSET_ID });
    
    // Успех! Сбрасываем счетчик и обновляем UI
    retryCount = 0;
    isPlaying = true;
    playBtn.textContent = '⏸';
    status.textContent = 'Играет: ' + s.name;

  } catch (err) {
    console.warn(`Ошибка потока (попытка ${retryCount + 1}):`, err);
    
    isPlaying = false;
    playBtn.textContent = '▶';

    // Если исчерпали попытки — переключаем на следующую
    if (retryCount >= MAX_RETRIES) {
      status.textContent = 'Поток недоступен, переключаем…';
      retryCount = 0; 
      setTimeout(nextStation, 1000);
    } else {
      // Иначе делаем повтор через 1.5 секунды
      retryCount++;
      status.textContent = `Ошибка. Повтор через 1.5 сек…`;
      
      clearTimeout(window.retryTimer);
      window.retryTimer = setTimeout(() => {
        playStation(current); // Пробуем ту же станцию
      }, 1500);
    }
  }
}

// ---------- Навигация ----------
function nextStation() {
  clearTimeout(window.retryTimer); // отменяем отложенные попытки
  retryCount = 0;
  if (!stations.length) return;
  playStation((current + 1) % stations.length);
}

function prevStation() {
  clearTimeout(window.retryTimer);
  retryCount = 0;
  if (!stations.length) return;
  playStation((current - 1 + stations.length) % stations.length);
}

function randomStation() {
  clearTimeout(window.retryTimer);
  retryCount = 0;
  if (!stations.length) return;
  if (stations.length === 1) return playStation(0);
  let r;
  do { r = Math.floor(Math.random() * stations.length); } while (r === current);
  playStation(r);
}

// ---------- Обработчики кнопок ----------
playBtn.addEventListener('click', async () => {
  if (!stations.length) return;
  
  // Если станция еще не выбрана — включаем случайную
  if (current === -1) {
    randomStation();
    return;
  }

  try {
    // Безопасная проверка состояния. Плагин в разных версиях возвращает разное.
    let playing = false;
    try {
      const state = await NativeAudio.isPlaying({ assetId: ASSET_ID });
      // Если вернулся объект с полем isPlaying — берем его. Если вернулся boolean — берем его.
      playing = (typeof state === 'object' && state !== null) ? state.isPlaying : state;
    } catch (e) {
      // Если метод упал, полагаемся на наш флаг
      playing = isPlaying;
    }
    
    if (playing) {
      await NativeAudio.pause({ assetId: ASSET_ID });
      isPlaying = false;
      playBtn.textContent = '▶';
      status.textContent = 'Пауза';
    } else {
      await NativeAudio.play({ assetId: ASSET_ID });
      isPlaying = true;
      playBtn.textContent = '⏸';
      status.textContent = 'Играет: ' + (stations[current]?.name || '');
    }
  } catch (e) {
    console.error('Ошибка управления плеером:', e);
    // Если произошла ошибка (например, поток умер, пока был на паузе), пробуем перезапустить станцию
    clearTimeout(window.retryTimer);
    retryCount = 0;
    playStation(current);
  }
});

nextBtn.addEventListener('click', nextStation);
prevBtn.addEventListener('click', prevStation);
shufBtn.addEventListener('click', randomStation);

// ---------- Горячие клавиши (для браузера) ----------
document.addEventListener('keydown', e => {
  if (e.code === 'Space')        { e.preventDefault(); playBtn.click(); }
  if (e.code === 'ArrowRight')   nextBtn.click();
  if (e.code === 'ArrowLeft')    prevBtn.click();
});

// ---------- Запуск ----------
initNativeAudio().then(() => {
  loadStations();
});