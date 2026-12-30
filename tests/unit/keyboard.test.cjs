const test = require('node:test');
const assert = require('node:assert/strict');
const browser = require('../browser.cjs');

test('keyboard maps directions and ignores modifiers and unrelated keys', () => {
  const { document, context, buttons } = browser();
  const input = new context.KeyboardInputManager();
  const actions = [];
  input.on('move', d => actions.push(d));
  input.on('restart', () => actions.push('restart'));
  input.on('keepPlaying', () => actions.push('continue'));
  for (const which of [38,39,40,37,75,76,74,72,87,68,83,65]) {
    assert.equal(document.send('keydown', { which }), true);
  }
  for (const key of ['altKey', 'ctrlKey', 'shiftKey', 'metaKey']) {
    assert.equal(document.send('keydown', { which: 38, [key]: true }), false);
  }
  assert.equal(document.send('keydown', { which: 42 }), false);
  document.send('keydown', { which: 82 });
  buttons['.retry-button'].send('click');
  buttons['.restart-button'].send('touchend');
  buttons['.keep-playing-button'].send('click');
  assert.deepEqual(actions, [0,1,2,3,0,1,2,3,0,1,2,3,'restart','restart','restart','continue']);
});

for (const pointer of [false, true]) {
  test(pointer ? 'pointer direction and threshold' : 'touch direction and threshold', () => {
    const { board, context } = browser(pointer);
    const input = new context.KeyboardInputManager();
    const moves = [];
    input.on('move', d => moves.push(d));
    const start = (x, y) => board.send(input.eventTouchstart, {
      pageX:x, pageY:y, touches:[{clientX:x,clientY:y}], targetTouches:[],
    });
    const end = (x,y) => board.send(input.eventTouchend, {
      pageX:x, pageY:y, touches:[], targetTouches:[], changedTouches:[{clientX:x,clientY:y}],
    });
    assert.equal(board.send(input.eventTouchstart, { touches:[{},{}], targetTouches:[{},{}] }), false);
    assert.equal(board.send(input.eventTouchend, { touches:[{}], targetTouches:[{}] }), false);
    for (const [x,y] of [[3,2],[0,-20],[25,0],[0,30],[-40,0]]) {
      assert.equal(start(0,0), true);
      assert.equal(board.send(input.eventTouchmove), true);
      end(x,y);
    }
    assert.deepEqual(moves, [0,1,2,3]);
  });
}

for (const key of ['Enter', ' ']) {
  test(`keyboard ${JSON.stringify(key)} on restart button restarts once`, () => {
    const { document, context, buttons } = browser();
    const input = new context.KeyboardInputManager();
    const restarts = [];
    input.on('restart', () => restarts.push('restart'));
    input.on('move', d => restarts.push(d));
    assert.equal(document.send('keydown', { which: 38 }), true);
    assert.deepEqual(restarts, [0]);
    restarts.length = 0;
    assert.equal(buttons['.restart-button'].send('keydown', { key }), true);
    assert.deepEqual(restarts, ['restart']);
  });
}

test('keydown on restart button ignores repeat, modifiers and other keys', () => {
  const { context, buttons } = browser();
  const input = new context.KeyboardInputManager();
  const restarts = [];
  input.on('restart', () => restarts.push('restart'));
  input.on('move', d => restarts.push(d));
  assert.equal(buttons['.restart-button'].send('keydown', { key: 'Enter', repeat: true }), false);
  assert.equal(buttons['.restart-button'].send('keydown', { key: ' ', repeat: true }), false);
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
    assert.equal(buttons['.restart-button'].send('keydown', { key: 'Enter', [modifier]: true }), false);
    assert.equal(buttons['.restart-button'].send('keydown', { key: ' ', [modifier]: true }), false);
  }
  for (const key of ['r', 'Escape', 'Tab', 82]) {
    assert.equal(buttons['.restart-button'].send('keydown', { key }), false);
  }
  assert.deepEqual(restarts, []);
  assert.equal(buttons['.restart-button'].send('keydown', { key: 'Enter' }), true);
  assert.deepEqual(restarts, ['restart']);
});

test('restart triggers: click, touchend, R and keyboard each restart exactly once', () => {
  const { document, context, buttons } = browser();
  const input = new context.KeyboardInputManager();
  const restarts = [];
  input.on('restart', () => restarts.push('restart'));
  input.on('keepPlaying', () => restarts.push('continue'));
  assert.equal(buttons['.restart-button'].send('click'), true);
  assert.deepEqual(restarts, ['restart']);
  restarts.length = 0;
  assert.equal(buttons['.restart-button'].send('touchend'), true);
  assert.deepEqual(restarts, ['restart']);
  restarts.length = 0;
  document.send('keydown', { which: 82 });
  assert.deepEqual(restarts, ['restart']);
  restarts.length = 0;
  assert.equal(buttons['.restart-button'].send('keydown', { key: ' ' }), true);
  assert.deepEqual(restarts, ['restart']);
  restarts.length = 0;
  assert.equal(buttons['.keep-playing-button'].send('keydown', { key: 'Enter' }), true);
  assert.deepEqual(restarts, ['continue']);
});
