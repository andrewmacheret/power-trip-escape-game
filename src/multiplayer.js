// Optional family play: peer-to-peer over WebRTC with Trystero. Public Nostr relays only introduce
// the browsers to each other. Each player shares only their own progress summary.
const APP_ID = 'andrewmacheret/power-trip-escape-game';

export function createMultiplayer({ onChange, chapter = 'chapter1' }) {
  let room = null;
  let progress = null;
  let mine = null;
  let code = '';
  let status = 'off';
  let unsubscribe = [];
  const players = new Map();
  const fakes = new Map();

  const emit = (event) => onChange({ players: list(), status, code, ...event });

  function list() {
    return [...players.values(), ...fakes.values()];
  }

  async function join(roomCode, summary) {
    await leave();
    code = roomCode;
    status = 'connecting';
    emit({});
    try {
      const { joinRoom } = await import('trystero');
      room = joinRoom({ appId: APP_ID }, `${chapter}-${roomCode}`);
      mine = summary;
      progress = room.makeUserState('progress', summary);
      unsubscribe.push(
        progress.onChange(
          (value, ctx) => {
            if (ctx.self) return;
            const before = players.get(ctx.userId);
            if (ctx.removed || !value) {
              players.delete(ctx.userId);
            } else {
              players.set(ctx.userId, { ...value, id: ctx.userId, online: ctx.online !== false });
            }
            emit({ before, after: players.get(ctx.userId) });
          },
          { replay: true }
        ),
        room.onUserJoin(() => {
          status = 'connected';
          // the initial value isn't sent to peers, so publish again for whoever just arrived
          publish();
          emit({});
        }),
        room.onUserLeave(({ userId }) => {
          const p = players.get(userId);
          if (p) players.set(userId, { ...p, online: false });
          emit({});
        })
      );
      status = 'waiting';
      publish();
      emit({});
    } catch (err) {
      console.warn('Multiplayer failed', err);
      status = 'error';
      emit({});
    }
  }

  async function leave() {
    unsubscribe.forEach((fn) => {
      try {
        fn();
      } catch {
        // already gone
      }
    });
    unsubscribe = [];
    if (room) {
      try {
        await room.leave();
      } catch {
        // already gone
      }
    }
    room = null;
    progress = null;
    mine = null;
    players.clear();
    code = '';
    status = 'off';
  }

  function publish() {
    if (progress && mine) progress.set({ ...mine, at: Date.now() }).catch(() => {});
  }

  function update(summary) {
    mine = summary;
    publish();
  }

  // ?dev only: pretend more people are playing
  function addFake(summary) {
    const id = `fake-${fakes.size + 1}`;
    fakes.set(id, { ...summary, id, online: true, fake: true });
    emit({ after: fakes.get(id) });
    return id;
  }

  function setFake(id, summary) {
    const before = fakes.get(id);
    fakes.set(id, { ...before, ...summary });
    emit({ before, after: fakes.get(id) });
  }

  function clearFakes() {
    fakes.clear();
    emit({});
  }

  return {
    join,
    leave,
    update,
    addFake,
    setFake,
    clearFakes,
    fakes,
    get players() {
      return list();
    },
    get status() {
      return status;
    },
    get code() {
      return code;
    },
    get active() {
      return status !== 'off' || fakes.size > 0;
    }
  };
}
