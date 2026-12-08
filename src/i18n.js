const messages = {
  en: {
    openSourceLicense: 'Open source (MIT)', repository: 'GitHub repository',
    file: 'File', opened: 'Opened file', open: 'Open TXT or PDF', change: 'Change file',
    drop: 'Drop a PDF or TXT file here to read it in a scrolling ribbon at your own pace.', playback: 'Playback', settings: 'Playback settings',
    play: 'Play', pause: 'Pause', replay: 'Replay', target: 'Target time (min)', speed: 'Speed',
    dynamic: 'Dynamic speed', count: 'Words in view (approx.)',
    dynamicTip: 'Slows down at commas, periods, paragraph breaks, and numbers. Between slowdowns, the ribbon speeds up to meet your target time.',
    space: 'Space', toggle: 'Play / pause', back: 'Rewind', forward: 'Advance', hold: 'Hold to skim',
    document: 'Document', view: 'Document view', full: 'Full document', stats: 'Document statistics',
    progress: 'Reading progress', language: 'Language', unit: 'wpm', average: 'Average', cruise: 'Cruising speed', avgShort: 'avg', minMax: 'min/max',
    elapsed: 'Elapsed', remaining: 'Remaining', opening: 'Opening document…',
    unsupported: 'Choose a TXT or PDF file.', empty: 'No readable text found. For scans, choose a PDF with selectable text.',
    password: 'This PDF is password-protected. Open an unlocked copy.',
    failed: 'Could not read this file. Try another TXT or PDF.',
    word: { one: 'word', other: 'words' }, character: { one: 'character', other: 'characters' }
  },
  uk: {
    openSourceLicense: 'Відкритий код (MIT)', repository: 'Репозиторій на GitHub',
    file: 'Файл', opened: 'Відкритий файл', open: 'Відкрити TXT або PDF', change: 'Змінити файл',
    drop: 'Перетягніть сюди файл PDF або TXT, щоб читати його в рухомій стрічці у власному темпі.', playback: 'Відтворення', settings: 'Налаштування відтворення',
    play: 'Почати', pause: 'Пауза', replay: 'З початку', target: 'Час читання (хв)', speed: 'Швидкість',
    dynamic: 'Динамічна швидкість', count: 'Слів у стрічці (приблизно)',
    dynamicTip: 'Стрічка сповільнюється на комах, крапках, межах абзаців і числах. Між ними вона прискорюється, щоб завершити читання у заданий час.',
    space: 'Пробіл', toggle: 'Почати / призупинити', back: 'Назад', forward: 'Уперед', hold: 'Утримуйте для швидкого гортання',
    document: 'Документ', view: 'Перегляд документа', full: 'Повний текст документа', stats: 'Статистика документа',
    progress: 'Перебіг читання', language: 'Мова', unit: 'слів/хв', average: 'Середня швидкість', cruise: 'Швидкість між уповільненнями', avgShort: 'сер.', minMax: 'мін/макс',
    elapsed: 'Минуло', remaining: 'Залишилося', opening: 'Відкриваємо документ…',
    unsupported: 'Виберіть файл TXT або PDF.', empty: 'Не знайдено тексту для читання. Для сканованих документів виберіть PDF, у якому можна виділяти текст.',
    password: 'Цей PDF захищено паролем. Відкрийте копію без пароля.',
    failed: 'Не вдалося прочитати файл. Спробуйте інший файл TXT або PDF.',
    word: { one: 'слово', few: 'слова', many: 'слів', other: 'слова' },
    character: { one: 'символ', few: 'символи', many: 'символів', other: 'символу' }
  }
};

const storageKey = 'text-ribbon.language';
let language = navigator.language.toLowerCase().startsWith('uk') ? 'uk' : 'en';
try {
  const saved = localStorage.getItem(storageKey);
  if (Object.hasOwn(messages, saved)) language = saved;
} catch { /* Storage can be disabled. */ }

export const t = key => messages[language][key];
export const formatSpeed = (value, compact = false) => value.toLocaleString(language, {
  notation: compact && value >= 10000 ? 'compact' : 'standard',
  maximumSignificantDigits: 4
});
export function formatCount(value, unit) {
  const form = new Intl.PluralRules(language).select(value);
  return value.toLocaleString(language) + ' ' + t(unit)[form];
}

export function applyLanguage(choice) {
  if (choice && Object.hasOwn(messages, choice)) {
    language = choice;
    try { localStorage.setItem(storageKey, language); } catch { /* Use the selection for this session. */ }
  }
  document.documentElement.lang = language;
  document.getElementById('language').value = language;
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', t(node.dataset.label));
  for (const node of document.querySelectorAll('[data-tip]')) node.title = t(node.dataset.tip);
}
