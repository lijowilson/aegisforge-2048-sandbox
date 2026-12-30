const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');

function fixture({ state = null } = {}) {
  const { context: app } = browser(false, true);
  const frames = [];
  class Display {
    actuate(grid, meta) { frames.push({ score: meta.score, moves: meta.moves }); }
    continueGame() {}
  }
  class Storage {
    getGameState() { return state; }
    getBestScore() { return 0; }
    setBestScore(score) { this.best = score; }
    setGameState(s) { this.saved = s; }
    clearGameState() { this.cleared = true; }
  }
  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  return { app, game, frames };
}

function loadCells(game, app, cells) {
  game.grid = new app.Grid(4);
  for (const [x, y, value] of cells) {
    game.grid.insertTile(new app.Tile({ x, y }, value));
  }
  game.addRandomTile = () => {};
}

test('a new game starts at zero moves while score display is unchanged', () => {
  const { game, frames } = fixture();
  assert.equal(game.moves, 0);
  assert.equal(game.score, 0);
  assert.deepEqual(frames, [{ score: 0, moves: 0 }]);
});

test('a merge on a row with several tiles increments moves once and score as before', () => {
  const { game, app } = fixture();
  loadCells(game, app, [[0, 0, 2], [1, 0, 2], [2, 0, 4]]);
  game.moves = 0;
  const beforeScore = game.score;
  game.move(3);
  assert.equal(game.moves, 1);
  assert.equal(game.score, beforeScore + 4);
  assert.ok(game.storageManager.saved);
});

test('a blocked direction leaves moves and score unchanged and does not save', () => {
  const { game, app } = fixture();
  loadCells(game, app, [[0, 0, 2]]);
  game.moves = 3;
  game.score = 7;
  game.storageManager.saved = undefined;
  game.move(3);
  assert.equal(game.moves, 3);
  assert.equal(game.score, 7);
  assert.equal(game.storageManager.saved, undefined);
});

test('ctrl+arrow and unrelated keys leave moves unchanged', () => {
  const { context: app, document } = browser(false, true);
  const frames = [];
  class Display { actuate(grid, meta) { frames.push(meta.moves); } }
  class Storage {
    getGameState() { return null; }
    getBestScore() { return 0; }
    setBestScore() {}
    setGameState() {}
  }
  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  const moves = document.send('keydown', { which: 39, ctrlKey: true });
  assert.equal(moves, false);
  document.send('keydown', { which: 90 });
  assert.equal(game.moves, 0);
  assert.deepEqual(frames, [0]);
});

test('HTMLActuator actuate updates moves when present', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const actuatorPath = path.resolve(__dirname, '../../js/html_actuator.js');
  const code = fs.readFileSync(actuatorPath, 'utf8');

  const doc = {
    querySelector(sel) { return { classList: { add() {} }, getElementsByTagName() { return [{ textContent: '' }]; } }; },
    getElementById(id) {
      if (id === 'moves-counter') {
        return (this._movesElem = this._movesElem || { textContent: '' });
      }
      return null;
    }
  };
  const sandbox = {
    document: doc,
    window: {
      requestAnimationFrame(cb) { cb(); }
    }
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: actuatorPath });
  const actuator = new ctx.HTMLActuator();
  actuator.actuate({ cells: [] }, { score: 0, bestScore: 0, moves: 7, terminated: false, over: false, won: false });
  assert.equal(doc._movesElem.textContent, 7);
});

test('HTMLActuator updateMoves updates moves container when present and ignores when missing', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const actuatorPath = path.resolve(__dirname, '../../js/html_actuator.js');
  const code = fs.readFileSync(actuatorPath, 'utf8');

  const docWithMoves = {
    querySelector(sel) { return null; },
    getElementById(id) {
      if (id === 'moves-counter') {
        return (this._movesElem = this._movesElem || { textContent: '' });
      }
      return null;
    }
  };
  const ctx1 = vm.createContext({ document: docWithMoves });
  vm.runInContext(code, ctx1, { filename: actuatorPath });
  const actuator1 = new ctx1.HTMLActuator();
  actuator1.updateMoves(42);
  assert.equal(docWithMoves._movesElem.textContent, 42);

  const docWithoutMoves = {
    querySelector(sel) { return null; },
    getElementById(id) { return null; }
  };
  const ctx2 = vm.createContext({ document: docWithoutMoves });
  vm.runInContext(code, ctx2, { filename: actuatorPath });
  const actuator2 = new ctx2.HTMLActuator();
  assert.doesNotThrow(() => actuator2.updateMoves(42));
});

test('serialize includes moves and setup restores a saved count', () => {
  const { game } = fixture();
  const serialized = game.serialize();
  assert.equal(serialized.moves, 0);
});

test('setup with a legacy save restores grid and score with zero moves', () => {
  const legacyState = {
    grid: { size: 4, cells: [[{ position: { x: 0, y: 0 }, value: 4 }, null, null, null], [null, null, null, null], [null, null, null, null], [null, null, null, null]] },
    score: 12,
    over: false,
    won: false,
    keepPlaying: false,
  };
  const { game, frames } = fixture({ state: legacyState });
  assert.equal(game.moves, 0);
  assert.equal(game.score, 12);
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4);
  assert.deepEqual(frames, [{ score: 12, moves: 0 }]);
});

test('setup with saved moves restores the count', () => {
  const savedState = {
    grid: { size: 4, cells: [[{ position: { x: 0, y: 0 }, value: 4 }, null, null, null], [null, null, null, null], [null, null, null, null], [null, null, null, null]] },
    score: 12,
    moves: 9,
    over: false,
    won: false,
    keepPlaying: false,
  };
  const { game, frames } = fixture({ state: savedState });
  assert.equal(game.moves, 9);
  assert.deepEqual(frames, [{ score: 12, moves: 9 }]);
});

test('restart clears storage and resets moves to zero', () => {
  const { game, frames } = fixture();
  game.moves = 5;
  game.score = 20;
  game.storageManager.cleared = false;
  game.restart();
  assert.equal(game.moves, 0);
  assert.equal(game.score, 0);
  assert.equal(game.storageManager.cleared, true);
  assert.deepEqual(frames.at(-1), { score: 0, moves: 0 });
});
