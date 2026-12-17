export const GAME_STATES = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY',
});

export class GameStateMachine {
  constructor(initialState = GAME_STATES.MENU) {
    this.current = initialState;
    this.previous = null;
    this.levelIndex = 0; // 0-based (0..6 for Levels 1..7)
    this.totalLevels = 7;
    this.stateTime = 0;
    this.listeners = new Set();
  }

  is(state) {
    return this.current === state;
  }

  transition(nextState, meta = {}) {
    if (!Object.values(GAME_STATES).includes(nextState)) {
      throw new Error(`Invalid game state: ${nextState}`);
    }
    this.previous = this.current;
    this.current = nextState;
    this.stateTime = 0;

    if (typeof meta.levelIndex === 'number') {
      this.levelIndex = Math.max(0, Math.min(this.totalLevels - 1, meta.levelIndex));
    }

    for (const listener of this.listeners) {
      listener(this.current, this.previous, meta);
    }
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  update(dt) {
    this.stateTime += dt;
  }
}
