const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');

test('direction keys drive actual grid changes and a blocked move has no side effects', () => {
  const { board, document, context: app, playback } = browser(false, true);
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
  assert.equal(playback.length, 1, 'The move must play exactly one swish');
  assert.match(playback[0], /^data:audio\/wav;base64,/);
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
  assert.equal(playback.length, playsAfterMerge + 1, 'A second real move swishes once more');

  // The same swish must accompany a swipe, which shares the move pipeline.
  const playsAfterSecondMove = playback.length;
  board.send('touchstart', {
    touches: [{ clientX: 300, clientY: 0 }],
    targetTouches: [{ clientX: 300, clientY: 0 }],
  });
  board.send('touchend', {
    touches: [],
    targetTouches: [],
    changedTouches: [{ clientX: 40, clientY: 0 }],
  });
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4, 'the swipe moved the tile back');
  assert.equal(playback.length, playsAfterSecondMove + 1, 'A swipe swishes exactly once');
  assert.match(playback[playsAfterSecondMove], /^data:audio\/wav;base64,/);
});

test('moves are counted once per real move and saved across moves', () => {
  const { document, context: app } = browser(false, true);
  const states = [];
  class Display { actuate(grid, state) { states.push(state.moves); } }
  class Storage {
    getGameState() { return null; }
    getBestScore() { return 0; }
    setBestScore() {}
    setGameState(state) { this.saved = state; }
  }
  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  game.grid = new app.Grid(4);
  game.grid.insertTile(new app.Tile({ x: 0, y: 0 }, 2));
  game.grid.insertTile(new app.Tile({ x: 1, y: 0 }, 2));
  game.addRandomTile = () => {};
  document.send('keydown', { which: 37 });
  assert.equal(game.moves, 1);
  assert.equal(game.storageManager.saved.moves, 1);
  assert.equal(states.at(-1), 1);
  const before = game.moves;
  document.send('keydown', { which: 37 });
  assert.equal(game.moves, before, 'blocked move does not increment');
  document.send('keydown', { which: 39, ctrlKey: true });
  assert.equal(game.moves, before);
  document.send('keydown', { which: 65 });
  assert.equal(game.moves, before);
  assert.equal(game.storageManager.saved.moves, before);
});

test('reloading a saved game restores moves, including legacy saves', () => {
  const { document, context: app } = browser(false, true);
  const frames = [];
  let stored = null;
  class Display { actuate(grid, state) { frames.push(state.moves); } }
  class Storage {
    getGameState() { return stored; }
    getBestScore() { return 9; }
    setBestScore() {}
    setGameState(state) { stored = state; }
  }
  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  assert.equal(game.moves, 0);
  assert.deepEqual(frames, [0]);
  stored = game.serialize();
  stored.moves = 4;
  const reloaded = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  assert.equal(reloaded.moves, 4);
  assert.equal(frames.at(-1), 4);
  delete stored.moves;
  const legacy = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  assert.equal(legacy.moves, 0);
  assert.equal(frames.at(-1), 0);
});


test('a named arrow keydown without a numeric code drives the real move pipeline', () => {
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
  game.addRandomTile = () => {};
  assert.equal(document.send('keydown', { key: 'ArrowLeft', which: 0 }), true);
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4, 'ArrowLeft merges the row');
  assert.equal(game.grid.cellContent({ x: 1, y: 0 }), null, 'origin cell is cleared');
  assert.equal(game.storageManager.best, 4);
  assert.deepEqual(frames, [0, 4]);
  assert.equal(saves.length, 2);
  assert.equal(playback.length, 1, 'The named-arrow move plays exactly one swish');
  assert.match(playback[0], /^data:audio\/wav;base64,/);

  // The same board can no longer move left: a blocked named-arrow move is silent.
  const playsAfterMerge = playback.length;
  assert.equal(document.send('keydown', { key: 'ArrowLeft', which: 0 }), true);
  assert.equal(playback.length, playsAfterMerge, 'Blocked named-arrow moves must be silent');
  assert.deepEqual(frames, [0, 4]);
  assert.equal(saves.length, 2);
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4);

  // Modified named arrows are ignored and change nothing.
  assert.equal(document.send('keydown', { key: 'ArrowRight', which: 0, ctrlKey: true }), false);
  assert.equal(playback.length, playsAfterMerge);
  assert.deepEqual(frames, [0, 4]);
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4);
});

test('keys typed in an editable target leave the board, score, moves, saves and sound untouched', () => {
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
  game.grid = new app.Grid(4);
  game.grid.insertTile(new app.Tile({ x: 0, y: 0 }, 2));
  game.grid.insertTile(new app.Tile({ x: 1, y: 0 }, 2));
  game.addRandomTile = () => {};
  const framesBefore = frames.length;
  const savesBefore = saves.length;
  const field = { tagName: 'INPUT' };
  const editable = { parentNode: { isContentEditable: true } };

  // Precondition: the board is untouched before any ignored key arrives.
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 2);
  assert.equal(game.score, 0);
  assert.equal(game.moves, 0);

  assert.equal(document.send('keydown', { which: 37, target: field }), false);
  assert.equal(document.send('keydown', { which: 82, target: field }), false);
  assert.equal(document.send('keydown', { which: 37, target: editable }), false);
  assert.equal(document.send('keydown', { which: 37, defaultPrevented: true }), false);
  assert.equal(document.send('keydown', { which: 37, isComposing: true }), false);
  assert.equal(document.send('keydown', { which: 37, keyCode: 229 }), false);

  // No state was mutated and the browser default was left alone.
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 2);
  assert.equal(game.grid.cellContent({ x: 1, y: 0 }).value, 2);
  assert.equal(game.score, 0);
  assert.equal(game.moves, 0);
  assert.equal(frames.length, framesBefore);
  assert.equal(saves.length, savesBefore);
  assert.equal(playback.length, 0, 'Ignored keys must not play a swish');

  // A later real keydown still merges, scores, counts, saves and swishes once.
  assert.equal(document.send('keydown', { which: 37 }), true);
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4);
  assert.equal(game.score, 4);
  assert.equal(game.moves, 1);
  assert.equal(game.storageManager.best, 4);
  assert.ok(saves.length > savesBefore, 'A real move persists game state');
  assert.equal(saves.at(-1).moves, 1);
  assert.equal(playback.length, 1, 'The real move plays exactly one swish');
  assert.match(playback[0], /^data:audio\/wav;base64,/);
  assert.deepEqual(frames.at(-1), { score: 4, moves: 1 });

  // Restart from a non-editable target still resets the game.
  assert.equal(document.send('keydown', { which: 82 }), true);
  assert.equal(game.score, 0);
  assert.equal(game.moves, 0);
  assert.equal(game.storageManager.cleared, true);
});

test('keyboard activation of the New Game button triggers GameManager restart exactly once per activation', () => {
  const { document, context: app } = browser(false, true);
  class Display {
    actuate() {}
    continueGame() {}
  }
  class Storage {
    getGameState() { return null; }
    getBestScore() { return 0; }
    setBestScore() {}
    setGameState() {}
    clearGameState() {}
  }

  // Count restarts by observing a side effect: GameManager.prototype.setup calls grid creation.
  let setups = 0;
  const OriginalGrid = app.Grid;
  app.Grid = function(size) {
    setups++;
    return new OriginalGrid(size);
  };

  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  const initialSetups = setups;
  assert.ok(initialSetups > 0, 'Game should have initialized at least once');

  const restartButton = document.querySelector('.restart-button');

  // Test Enter
  restartButton.send('keydown', { key: 'Enter', repeat: false });
  assert.strictEqual(setups, initialSetups + 1, 'Enter should trigger restart once');

  // Test Space
  restartButton.send('keydown', { key: ' ', repeat: false });
  assert.strictEqual(setups, initialSetups + 2, 'Space should trigger restart once');

  // Test R key (via document)
  document.send('keydown', { which: 82 });
  assert.strictEqual(setups, initialSetups + 3, 'R key should trigger restart once');

  // Test Repeat suppression
  restartButton.send('keydown', { key: 'Enter', repeat: true });
  assert.strictEqual(setups, initialSetups + 3, 'Repeating Enter should NOT trigger restart');

  // Test click
  restartButton.send('click');
  assert.strictEqual(setups, initialSetups + 4, 'Click should trigger restart once');
});
