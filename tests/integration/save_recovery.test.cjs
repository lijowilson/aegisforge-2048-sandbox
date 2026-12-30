const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('integration: recovery from malformed JSON and subsequent save/reload', () => {
  const { context: app } = browser(false, true);
  const filename = path.resolve(__dirname, '../../js/local_storage_manager.js');
  vm.runInContext(fs.readFileSync(filename, 'utf8'), app, { filename });

  const manager = new app.LocalStorageManager();
  manager.storage.setItem('bestScore', '100');
  manager.storage.setItem('gameState', 'corrupted-json-state');
  manager.storage.setItem('unrelatedKey', 'unrelatedValue');

  // Launch / getGameState should discard corrupted gameState and return null
  const initialState = manager.getGameState();
  assert.equal(initialState, null);

  // gameState key should be removed, bestScore and unrelatedKey preserved
  assert.equal(manager.storage.getItem('gameState'), undefined);
  assert.equal(manager.getBestScore(), '100');
  assert.equal(manager.storage.getItem('unrelatedKey'), 'unrelatedValue');

  // Next valid save should persist normally and reload successfully
  const newState = { grid: { size: 4, cells: [] }, score: 12, over: false, won: false, keepPlaying: false };
  manager.setGameState(newState);

  const reloadedState = manager.getGameState();
  assert.deepEqual(JSON.parse(JSON.stringify(reloadedState)), newState);
});



test('integration: recovery from malformed JSON and subsequent save/reload with GameManager', () => {
  const { context: app } = browser(false, true);
  const lsFilename = path.resolve(__dirname, '../../js/local_storage_manager.js');
  vm.runInContext(fs.readFileSync(lsFilename, 'utf8'), app, { filename: lsFilename });

  class DummyActuator {
    actuate() {}
  }

  const storage = new app.LocalStorageManager();
  storage.storage.setItem('bestScore', '150');
  storage.storage.setItem('gameState', 'not-valid-json');

  const game1 = new app.GameManager(4, app.KeyboardInputManager, DummyActuator, app.LocalStorageManager);
  assert.equal(game1.score, 0);
  assert.equal(game1.moves, 0);
  let tileCount = 0;
  game1.grid.cells.forEach(column => {
    column.forEach(cell => {
      if (cell) tileCount++;
    });
  });
  assert.equal(tileCount, 2);
  assert.equal(game1.storageManager.getBestScore(), '150');

  game1.move(0);
  const scoreAfterMove = game1.score;
  const movesAfterMove = game1.moves;

  const game2 = new app.GameManager(4, app.KeyboardInputManager, DummyActuator, app.LocalStorageManager);
  assert.equal(game2.score, scoreAfterMove);
  assert.equal(game2.moves, movesAfterMove);
});
