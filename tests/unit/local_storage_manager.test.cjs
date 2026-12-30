const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fixture() {
  const { context: app } = browser(false, true);
  const filename = path.resolve(__dirname, '../../js/local_storage_manager.js');
  vm.runInContext(fs.readFileSync(filename, 'utf8'), app, { filename });
  const manager = new app.LocalStorageManager();
  const store = manager.storage._data;
  return { app, store, manager };
}

test('malformed JSON in the game state is discarded while best score and other keys survive', () => {
  const { manager, store } = fixture();
  store.bestScore = '52';
  store.gameState = '{\"score\": 8, \"grid\":';
  store.unrelated = 'keep me';

  const state = manager.getGameState();

  assert.equal(state, null);
  assert.deepEqual(Object.keys(store).sort(), ['bestScore', 'unrelated']);
  assert.equal(manager.getBestScore(), '52');
  assert.equal(store.unrelated, 'keep me');
});

test('schema-less game state values are also treated as corrupt', () => {
  const { manager, store } = fixture();
  store.bestScore = '5';
  store.gameState = 'null';
  store.unrelated = 'a';

  const state = manager.getGameState();

  assert.equal(state, null);
  assert.deepEqual(Object.keys(store).sort(), ['bestScore', 'unrelated']);
  assert.equal(manager.getBestScore(), '5');
  assert.equal(store.unrelated, 'a');
});

test('a valid saved state still restores and an absent save yields null', () => {
  const { manager, store } = fixture();
  assert.equal(manager.getGameState(), null);
  assert.deepEqual(Object.keys(store), []);

  const saved = JSON.parse(JSON.stringify({ grid: { size: 4, cells: [] }, score: 24, over: false, won: false, keepPlaying: false }));
  store.bestScore = '7';
  store.gameState = JSON.stringify(saved);
  store.unrelated = 'b';

  const restored = manager.getGameState();
  assert.deepEqual(JSON.parse(JSON.stringify(restored)), saved);
  assert.deepEqual(Object.keys(store).sort(), ['bestScore', 'gameState', 'unrelated']);
});
