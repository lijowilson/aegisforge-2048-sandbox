const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');

test('direction keys drive actual grid changes and a blocked move has no side effects', () => {
  const { document, context: app, playback } = browser(false, true);
  const frames = [];
  const saves = [];
  class Display {
    actuate(grid, state) { frames.push(state.score); }
  }
  class Storage {
    getGameState() { return null; }
    getBestScore() { return 0; }
    setBestScore(score) { this.best = score; }
    setGameState(state) { saves.push(state); }
  }
  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  game.grid = new app.Grid(4);
  game.grid.insertTile(new app.Tile({ x: 0, y: 0 }, 2));
  game.grid.insertTile(new app.Tile({ x: 1, y: 0 }, 2));
  // Eliminate only the random spawn after the merge.
  game.addRandomTile = () => {};
  document.send('keydown', { which: 37 });
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4);
  assert.equal(game.storageManager.best, 4);
  assert.deepEqual(frames, [0,4]);
  assert.equal(saves.length, 2);
  const playsAfterMerge = playback.length;
  document.send('keydown', { which: 37 });
  assert.equal(playback.length, playsAfterMerge, 'Blocked moves must be silent');
  document.send('keydown', { which: 39, ctrlKey: true });
  assert.equal(playback.length, playsAfterMerge, 'Modified keys must be silent');
  assert.deepEqual(frames, [0,4]);
  assert.equal(saves.length, 2);
  document.send('keydown', { which: 39 });
  assert.equal(game.grid.cellContent({ x: 3, y: 0 }).value, 4);
  assert.deepEqual(frames, [0,4,4]);
});
