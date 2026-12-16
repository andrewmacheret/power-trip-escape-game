// Saved progress in localStorage, so a refresh or rejoin picks up where you left off.
// v2: the round-two puzzles changed, so old saves can't be reused (except the player's name).
// Each chapter keeps its own save; Chapter 1 keeps the original key so existing saves still load.
const CHAPTER1_KEY = 'power-trip:v2';
const OLD_KEY = 'power-trip:v1';
const CHAPTER_KEY = 'power-trip:chapter';
let KEY = CHAPTER1_KEY;

export function storageKey(chapter) {
  return chapter.id === 'chapter1' ? CHAPTER1_KEY : `power-trip:${chapter.id}:v1`;
}

// The chapter in the URL wins, then the last one played, then Chapter 1.
export function pickChapter(param, count) {
  const wanted = Number(param);
  if (Number.isInteger(wanted) && wanted >= 1 && wanted <= count) return wanted;
  try {
    const saved = Number(localStorage.getItem(CHAPTER_KEY));
    if (Number.isInteger(saved) && saved >= 1 && saved <= count) return saved;
  } catch {
    // no storage
  }
  return 1;
}

export function rememberChapter(n) {
  try {
    localStorage.setItem(CHAPTER_KEY, String(n));
  } catch {
    // no storage
  }
}

export function chapterEnded(chapter) {
  try {
    return !!JSON.parse(localStorage.getItem(storageKey(chapter)) || 'null')?.ended;
  } catch {
    return false;
  }
}

export function freshState(chapter) {
  return {
    name: '',
    scene: chapter.start,
    visited: [chapter.start],
    found: {},
    items: [],
    solved: {},
    hints: {},
    goat: chapter.goat?.start ?? 0,
    toggles: {},
    room: '',
    music: true,
    introSeen: false,
    ended: false
  };
}

export function loadState(chapter) {
  KEY = storageKey(chapter);
  const fresh = freshState(chapter);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') return { ...fresh, ...saved };
    // a new chapter carries over who you are, your room and your music setting
    const carry = JSON.parse(localStorage.getItem(KEY === CHAPTER1_KEY ? OLD_KEY : CHAPTER1_KEY) || 'null');
    if (carry && typeof carry === 'object') {
      const keep = { name: carry.name || '', room: carry.room || '' };
      if (KEY !== CHAPTER1_KEY) Object.assign(keep, { music: carry.music !== false, drawerCollapsed: !!carry.drawerCollapsed });
      return { ...fresh, ...keep };
    }
  } catch {
    // ignore broken saves
  }
  return fresh;
}

export function saveState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // private mode or full storage: keep playing without saving
  }
}

export function clearState() {
  localStorage.removeItem(KEY);
}
