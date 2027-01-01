const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');

test('a real game keeps moving and saving when swish generation fails, then plays after recovery', () => {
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
    clearGameState() {}
  }

  // Inject a deterministic failing host service before building the game.
  let failEncoding = true;
  let encodeAttempts = 0;
  const originalSoundManager = app.SoundManager;
  app.SoundManager = function () {
    const sm = new originalSoundManager();
    const realEncode = sm.encodeDataUri.bind(sm);
    sm.encodeDataUri = function (bytes) {
      encodeAttempts++;
      if (failEncoding) throw new Error('host encoder unavailable');
      return realEncode(bytes);
    };
    return sm;
  };

  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  const savesBaseline = saves.length;
  const playBaseline = playback.length;
  const encodeBaseline = encodeAttempts;
  assert.equal(game.score, 0);
  assert.equal(game.moves, 0);

  game.grid = new app.Grid(4);
  game.grid.insertTile(new app.Tile({ x: 0, y: 0 }, 2));
  game.grid.insertTile(new app.Tile({ x: 1, y: 0 }, 2));
  game.addRandomTile = () => {};

  // Legal move while encoding fails: game advances and saves, no playback.
  assert.equal(document.send('keydown', { which: 37 }), true);
  assert.equal(game.grid.cellContent({ x: 0, y: 0 }).value, 4, 'move landed');
  assert.equal(game.score, 4);
  assert.equal(game.moves, 1);
  assert.equal(game.storageManager.best, 4);
  assert.ok(saves.length > savesBaseline, 'state persisted during failure');
  assert.equal(saves.at(-1).moves, 1);
  assert.equal(frames.at(-1).moves, 1);
  assert.equal(playback.length, playBaseline, 'no sound while encoding failed');
  assert.equal(encodeAttempts - encodeBaseline, 1, 'failing service was exercised');
  assert.equal(game.soundManager.cache.swish, null);

  // Recover the host service: next legal move retries, plays, and caches.
  failEncoding = false;
  game.moves = 1;
  game.addRandomTile = () => {};
  assert.equal(document.send('keydown', { which: 40 }), true);
  assert.equal(game.moves, 2);
  assert.equal(playback.length, playBaseline + 1, 'sound plays after recovery');
  assert.match(playback[playBaseline], /^data:audio\/wav;base64,/);
  const cached = game.soundManager.cache.swish;
  assert.ok(cached);
  const encodeAfterRecovery = encodeAttempts;

  // Subsequent move reuses cached clip without re-encoding.
  assert.equal(generateAnotherMove(), true);
  assert.equal(encodeAttempts, encodeAfterRecovery, 'cached clip reused');
  assert.equal(playback.length, playBaseline + 2);
  assert.equal(playback.at(-1), cached);

  function generateAnotherMove() {
    game.grid = new app.Grid(4);
    game.grid.insertTile(new app.Tile({ x: 0, y: 0 }, 2));
    game.grid.insertTile(new app.Tile({ x: 1, y: 0 }, 2));
    game.addRandomTile = () => {};
    return document.send('keydown', { which: 37 });
  }
});
