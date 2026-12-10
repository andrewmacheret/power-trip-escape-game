// Saved progress in localStorage, so a refresh or rejoin picks up where you left off.
const KEY = 'power-trip:v1';

export function freshState(chapter) {
  return {
    name: '',
    scene: chapter.start,
    visited: [chapter.start],
    found: {},
    items: [],
    solved: {},
    hints: {},
    goat: chapter.goat.start,
    room: '',
    muted: false,
    introSeen: false,
    ended: false
  };
}

export function loadState(chapter) {
  const fresh = freshState(chapter);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') return { ...fresh, ...saved };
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
