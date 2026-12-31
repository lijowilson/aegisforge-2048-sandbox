const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');

function fixture() {
  const { document, context: app, playback } = browser(false, true);
  const frames = [];
  const saves = [];
  class Display {
    actuate(grid, state) { frames.push({ score: state.score, moves: state.moves }); }
    continueGame() {}
  }
  class Storage {
    getGameState() { return null; }
    getBestScore() { return 0; }
    setBestScore(score) { this.best = score; }
    setGameState(state) { saves.push(state); }
    clearGameState() { this.cleared = true; }
  }
  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  // Deterministic starting board: two 2s that merge on a left move.
  game.grid = new app.Grid(4);
  game.grid.insertTile(new app.Tile({ x: 0, y: 0 }, 2));
  game.grid.insertTile(new app.Tile({ x: 1, y: 0 }, 2));
  game.addRandomTile = () => {};
  frames.length = 0;
  saves.length = 0;
  return { document, app, game, frames, saves, playback };
}

test('invalid commands from the input boundary change nothing and a later legal move updates once', () => {
  const { document, game, frames, saves, playback } = fixture();
  const snapshot = game.serialize();

  // Precondition: the deterministic board is untouched.
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 2);
  assert.equal(game.grid.cellContent({ x: 1, y: 0 }).value, 2);
  assert.equal(game.score, 0);
  assert.equal(game.moves, 0);

  // Deliver malformed direction codes straight into the manager's move pipeline.
  for (const bad of [undefined, null, NaN, '2', 0.5, 5, -1, 'up', true]) {
    assert.doesNotThrow(() => game.move(bad));
  }

  // No tiles, score, moves, redraw, save or sound resulted from the rejected input.
  assert.deepEqual(game.serialize(), snapshot);
  assert.equal(game.score, 0);
  assert.equal(game.moves, 0);
  assert.equal(frames.length, 0, 'rejected input must not redraw');
  assert.equal(saves.length, 0, 'rejected input must not save');
  assert.equal(playback.length, 0, 'rejected input must not play sound');

  // A subsequent legal keydown merges the row exactly once and persists once.
  assert.equal(document.send('keydown', { which: 37 }), true);
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4);
  assert.equal(game.grid.cellContent({ x: 1, y: 0 }), null);
  assert.equal(game.score, 4);
  assert.equal(game.moves, 1);
  assert.equal(saves.length, 1, 'the legal move saves exactly once');
  assert.equal(saves[0].moves, 1);
  assert.deepEqual(frames, [{ score: 4, moves: 1 }], 'the legal move redraws exactly once');
  assert.equal(playback.length, 1, 'the legal move plays exactly one swish');
  assert.match(playback[0], /^data:audio\/wav;base64,/);
});
