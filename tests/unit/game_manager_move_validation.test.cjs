const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');

function fixture({ cells = [[0, 0, 2], [1, 0, 2]] } = {}) {
  const { context: app, playback, document } = browser(false, true);
  const frames = [];
  const saves = [];
  class Display {
    actuate(grid, meta) { frames.push({ score: meta.score, moves: meta.moves }); }
    continueGame() {}
  }
  class Storage {
    getGameState() { return null; }
    getBestScore() { return 0; }
    setBestScore(score) { this.best = score; }
    setGameState(state) { saves.push(state); }
    clearGameState() {}
  }
  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  game.grid = new app.Grid(4);
  for (const [x, y, value] of cells) {
    game.grid.insertTile(new app.Tile({ x, y }, value));
  }
  game.addRandomTile = () => {};
  frames.length = 0;
  saves.length = 0;
  return { app, game, frames, saves, playback, document };
}

const rejected = [undefined, null, NaN, Infinity, -Infinity, -1, 4, 0.5, 2.0000001, '0', '2', '', ' ', 'up', true, false, [], {}, [0], () => 0, Symbol('d')];

for (const value of rejected) {
  test(`rejects ${typeof value === 'symbol' ? 'symbol' : JSON.stringify(value === Infinity ? null : value)} without effects`, () => {
    const { game, frames, saves, playback } = fixture();
    const snapshot = game.serialize();
    assert.equal(game.score, 0);
    assert.equal(game.moves, 0);
    assert.doesNotThrow(() => game.move(value));
    assert.deepEqual(game.serialize(), snapshot);
    assert.equal(game.score, 0);
    assert.equal(game.moves, 0);
    assert.equal(frames.length, 0, 'no redraw');
    assert.equal(saves.length, 0, 'no state saved');
    assert.equal(playback.length, 0, 'no sound');
    // Subsequent legal move still works after the rejection.
    game.move(3);
    assert.equal(game.score, 4);
    assert.equal(game.moves, 1);
    assert.equal(saves.length, 1);
    assert.equal(playback.length, 1);
  });
}

test('direction 0 (up) merges tiles as before', () => {
  const { game, saves, playback } = fixture({ cells: [[0, 0, 2], [0, 1, 2]] });
  game.move(0);
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4);
  assert.equal(game.score, 4);
  assert.equal(game.moves, 1);
  assert.equal(saves.length, 1);
  assert.equal(playback.length, 1);
});

test('direction 1 (right) merges tiles as before', () => {
  const { game } = fixture({ cells: [[2, 0, 2], [3, 0, 2]] });
  game.move(1);
  assert.equal(game.grid.cellContent({ x: 3, y: 0 }).value, 4);
  assert.equal(game.score, 4);
  assert.equal(game.moves, 1);
});

test('direction 2 (down) moves and merges tiles as before', () => {
  const { game } = fixture({ cells: [[3, 2, 2], [3, 3, 2]] });
  game.move(2);
  assert.equal(game.grid.cellContent({ x: 3, y: 3 }).value, 4);
  assert.equal(game.score, 4);
  assert.equal(game.moves, 1);
});

test('direction 3 (left) merges tiles as before', () => {
  const { game } = fixture({ cells: [[0, 0, 2], [1, 0, 2]] });
  game.move(3);
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4);
  assert.equal(game.score, 4);
  assert.equal(game.moves, 1);
});

test('a blocked move stays unchanged and silent', () => {
  const { game, frames, saves, playback } = fixture({ cells: [[0, 0, 2]] });
  game.move(3);
  assert.equal(game.moves, 0);
  assert.equal(game.score, 0);
  assert.equal(frames.length, 0);
  assert.equal(saves.length, 0);
  assert.equal(playback.length, 0);
});

test('game over terminates moves while invalid codes are also ignored', () => {
  const { game, frames, playback } = fixture({ cells: [[0, 0, 2], [1, 0, 2]] });
  game.over = true;
  game.move(3);
  assert.equal(game.moves, 0);
  assert.equal(game.score, 0);
  assert.equal(frames.length, 0);
  assert.equal(playback.length, 0);
  game.over = false;
  game.won = true;
  game.move(3);
  assert.equal(game.moves, 0);
  game.won = false;
  game.move(3);
  assert.equal(game.moves, 1);
});
