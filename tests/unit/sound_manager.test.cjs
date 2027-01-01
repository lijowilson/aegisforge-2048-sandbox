const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');

function fixture() {
  const { context: app, playback } = browser(false, true);
  class Display { actuate() {} }
  class Storage {
    getGameState() { return null; }
    getBestScore() { return 0; }
    setBestScore() {}
    setGameState() {}
  }
  const game = new app.GameManager(4, app.KeyboardInputManager, Display, Storage);
  game.grid = new app.Grid(4);
  for (const x of [0, 1]) game.grid.insertTile(new app.Tile({ x, y: 0 }, 2));
  game.addRandomTile = () => {};
  return { app, game, playback };
}

test('only a board change plays a swish, even on repeated moves', () => {
  const { game, playback } = fixture();
  game.move(3);
  assert.equal(game.score, 4);
  assert.equal(playback.length, 1);
  game.move(3);
  assert.equal(playback.length, 1);
  game.move(2);
  assert.equal(playback.length, 2);
  assert.equal(playback[0], playback[1]);
  game.over = true;
  game.move(1);
  assert.equal(playback.length, 2);
});

test('the swish is a non-silent 8-bit mono PCM clip with a valid WAV envelope', () => {
  const { game, app } = fixture();
  const sound = game.soundManager;
  const clip = sound.buildSwish();
  const wav = Buffer.from(clip.uri.split(',')[1], 'base64');
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt32LE(24), 8000);
  assert.equal(wav.readUInt16LE(34), 8);
  assert.equal(wav.toString('ascii', 36, 40), 'data');
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
  assert.equal(wav.length - 44, 960);
  assert.equal(wav[44], 128);
  assert.equal(wav.at(-1), 128);
  assert.ok(clip.peak > 10 && clip.peak < 128);
  for (let i = 0; i < clip.samples.length; i++) assert.equal(wav[i + 44], clip.samples[i] + 128);
  app.btoa = undefined;
  assert.equal(sound.buildSwish().uri, clip.uri);
  for (const s of ['a','ab','abc']) assert.equal(sound.toBase64(s), btoa(s));
});

test('missing API, rejected playback and throwing audio do not disrupt moves', () => {
  const { app, game } = fixture();
  app.Audio = undefined;
  assert.equal(game.playMoveSound(), false);
  app.Audio = class { play() { throw new Error('blocked'); } };
  assert.equal(game.playMoveSound(), false);
  app.Audio = class { play() { return Promise.reject(new Error('denied')); } };
  assert.equal(game.playMoveSound(), true);
  game.soundManager = null;
  assert.equal(game.playMoveSound(), false);
  game.move(3);
  assert.equal(game.score, 4);
});



test('generation failure returns false, plays nothing, caches nothing and retries on recovery', () => {
  const { app, game, playback } = fixture();
  const sound = game.soundManager;
  const realBuild = sound.buildSwish.bind(sound);
  let builds = 0;
  let failing = true;
  sound.buildSwish = function () {
    builds++;
    if (failing) throw new Error('encoder down');
    return realBuild();
  };

  const playBaseline = playback.length;
  const buildBaseline = builds;
  assert.equal(game.playMoveSound(), false, 'generation failure reports false');
  assert.equal(builds - buildBaseline, 1, 'buildSwish was attempted once');
  assert.equal(playback.length, playBaseline, 'no playback attempted');
  assert.equal(sound.cache.swish, null, 'failed clip is not cached');

  failing = false;
  assert.equal(game.playMoveSound(), true, 'retry after recovery succeeds');
  assert.equal(builds - buildBaseline, 2, 'generation retried on next request');
  assert.equal(playback.length, playBaseline + 1, 'sound played exactly once');
  const cached = sound.cache.swish;
  assert.match(cached, /^data:audio\/wav;base64,/);

  assert.equal(game.playMoveSound(), true, 'later play reuses the clip');
  assert.equal(builds - buildBaseline, 2, 'no regeneration once cached');
  assert.equal(playback.length, playBaseline + 2);
  assert.equal(playback.at(-1), cached, 'reused URI matches cached clip');
  assert.equal(sound.cache.swish, cached);
});

test('a failing encode step is tolerated during playSwish and does not escape', () => {
  const { game, playback } = fixture();
  const sound = game.soundManager;
  const realEncode = sound.encodeDataUri.bind(sound);
  let encodes = 0;
  sound.encodeDataUri = function (bytes) {
    encodes++;
    if (encodes === 1) throw new Error('btoa blew up');
    return realEncode(bytes);
  };
  const playBaseline = playback.length;
  assert.equal(game.playMoveSound(), false);
  assert.equal(encodes, 1);
  assert.equal(playback.length, playBaseline);
  assert.equal(sound.cache.swish, null);
  assert.equal(game.playMoveSound(), true);
  assert.equal(encodes, 2);
  assert.equal(playback.length, playBaseline + 1);
});
