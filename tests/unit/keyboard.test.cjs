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

for (const [key, direction] of [['ArrowUp', 0], ['ArrowRight', 1], ['ArrowDown', 2], ['ArrowLeft', 3]]) {
  test(`named ${key} moves ${direction} once when no numeric code is present`, () => {
    for (const which of [undefined, 0]) {
      const { document, context } = browser();
      const input = new context.KeyboardInputManager();
      const moves = [];
      input.on('move', d => moves.push(d));
      const event = { key };
      if (which !== undefined) event.which = which;
      assert.equal(document.send('keydown', event), true);
      assert.deepEqual(moves, [direction]);
    }
  });
}

test('numeric which takes precedence over a named arrow key when both are present', () => {
  const { document, context } = browser();
  const input = new context.KeyboardInputManager();
  const moves = [];
  input.on('move', d => moves.push(d));
  assert.equal(document.send('keydown', { which: 38, key: 'ArrowLeft' }), true);
  assert.deepEqual(moves, [0]);
  assert.equal(document.send('keydown', { which: 65, key: 'ArrowRight' }), true);
  assert.deepEqual(moves, [0, 3]);
});

test('named arrow keys respect modifiers and unrelated keys stay unhandled', () => {
  for (const key of ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) {
    const { document, context } = browser();
    const input = new context.KeyboardInputManager();
    const moves = [];
    input.on('move', d => moves.push(d));
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
      assert.equal(document.send('keydown', { key, [modifier]: true }), false);
    }
    assert.equal(document.send('keydown', { key: 'Enter' }), false);
    assert.equal(document.send('keydown', { key: 'a' }), false);
    assert.equal(document.send('keydown', {}), false);
    assert.deepEqual(moves, []);
  }
});

function textEntryTargets() {
  const input = { tagName: 'INPUT' };
  const textarea = { tagName: 'textarea' };
  const select = { nodeName: 'SELECT' };
  const nested = { parentNode: { isContentEditable: true } };
  const editable = { getAttribute: name => (name === 'contenteditable' ? '' : null) };
  return [
    ['input', input],
    ['textarea', textarea],
    ['select', select],
    ['contenteditable descendant', nested],
    ['contenteditable attribute', editable],
  ];
}

for (const [name, target] of textEntryTargets()) {
  test(`keydown from ${name} leaves default behavior alone and emits nothing`, () => {
    const { document, context } = browser();
    const input = new context.KeyboardInputManager();
    const actions = [];
    input.on('move', d => actions.push(d));
    input.on('restart', () => actions.push('restart'));
    assert.equal(document.send('keydown', { which: 38, target }), false);
    assert.equal(document.send('keydown', { which: 82, target }), false);
    assert.deepEqual(actions, []);
  });
}

test('keydown already prevented or in IME composition is ignored without default changes', () => {
  const { document, context } = browser();
  const input = new context.KeyboardInputManager();
  const actions = [];
  input.on('move', d => actions.push(d));
  input.on('restart', () => actions.push('restart'));
  assert.equal(document.send('keydown', { which: 38, defaultPrevented: true }), false);
  assert.equal(document.send('keydown', { which: 38, isComposing: true }), false);
  assert.equal(document.send('keydown', { which: 82, keyCode: 229 }), false);
  assert.deepEqual(actions, []);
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
