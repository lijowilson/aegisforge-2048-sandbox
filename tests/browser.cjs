const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');

// Provide only browser event registration. Load the actual scripts unchanged.
module.exports = function browser(pointer = false, game = false) {
  function target() {
    const listeners = {};
    return {
      addEventListener(type, listener) { listeners[type] = listener; },
      send(type, values = {}) {
        let prevented = false;
        listeners[type]({ preventDefault() { prevented = true; }, ...values });
        return prevented;
      },
    };
  }
  const board = target();
  const buttons = {};
  const document = {
    ...target(),
    getElementsByClassName: () => [board],
    querySelector: selector => buttons[selector] ??= target(),
  };
  // Observe playback attempts without sending audio to a device. Reject an
  // inconsistent embedded WAVE header instead of making play() always succeed.
  const playback = [];
  class Audio {
    constructor(src) { this.src = src; }
    play() {
      playback.push(this.src);
      if (/^data:audio\/(?:x-)?wav;base64,/i.test(this.src)) {
        const wav = Buffer.from(this.src.split(',')[1], 'base64');
        assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
        assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
        assert.equal(wav.readUInt32LE(4) + 8, wav.length, 'Embedded WAV has inconsistent RIFF length');
      }
      return Promise.resolve();
    }
  }
  const context = vm.createContext({ btoa, document, Audio, navigator: { msPointerEnabled: pointer } });
  context.window = context;
  const names = ['keyboard_input_manager'];
  if (game) names.push('tile', 'grid', 'sound_manager', 'game_manager');
  for (const name of names) {
    const filename = path.resolve(__dirname, '../js', name + '.js');
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  return { board, buttons, document, context, playback };
};
