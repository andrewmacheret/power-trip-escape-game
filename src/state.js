// Saved progress in localStorage, so a refresh or rejoin picks up where you left off.
// v2: the round-two puzzles changed, so old saves can't be reused (except the player's name).
const KEY = 'power-trip:v2';
const OLD_KEY = 'power-trip:v1';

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
    music: true,
    introSeen: false,
    ended: false
  };
}

export function loadState(chapter) {
  const fresh = freshState(chapter);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') return { ...fresh, ...saved };
    const old = JSON.parse(localStorage.getItem(OLD_KEY) || 'null');
    if (old && typeof old === 'object') return { ...fresh, name: old.name || '', room: old.room || '' };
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
