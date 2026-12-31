const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const actuatorPath = path.resolve(__dirname, '../../js/html_actuator.js');
const actuatorCode = fs.readFileSync(actuatorPath, 'utf8');

function makeElement() {
  const classes = new Set();
  return {
    textContent: '',
    children: [],
    firstChild: null,
    get elements() {
      return this.children;
    },
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); },
    },
    getElementsByTagName(tag) {
      return this.children.filter(child => child.tagName === tag.toUpperCase());
    },
    appendChild(child) {
      this.children.push(child);
      this.firstChild = this.children[0];
      return child;
    },
    removeChild(child) {
      this.children = this.children.filter(item => item !== child);
      this.firstChild = this.children[0] || null;
      return child;
    },
  };
}

function fixture({ withStatus }) {
  const messageContainer = makeElement();
  messageContainer.appendChild({ tagName: 'P', textContent: '' });
  const statusContainer = withStatus ? makeElement() : null;
  const elements = {
    '.tile-container': makeElement(),
    '.score-container': makeElement(),
    '.best-container': makeElement(),
    '.game-message': messageContainer,
    '.game-status': statusContainer,
  };
  const document = {
    querySelector(selector) {
      return elements[selector] || null;
    },
    getElementById(id) {
      return id === 'moves-counter' ? makeElement() : null;
    },
  };
  const context = vm.createContext({ document, window: {} });
  context.window = context;
  vm.runInContext(actuatorCode, context, { filename: actuatorPath });
  const actuator = new context.HTMLActuator();
  return { actuator, messageContainer, statusContainer };
}

test('winning announces the win in the status region and keeps the visible message', () => {
  const { actuator, messageContainer, statusContainer } = fixture({ withStatus: true });
  assert.equal(statusContainer.textContent, '', 'starts as an empty region');

  actuator.message(true);

  assert.equal(statusContainer.textContent, 'You win!');
  assert.equal(messageContainer.getElementsByTagName('p')[0].textContent, 'You win!');
  assert.equal(messageContainer.classList.contains('game-won'), true);
  assert.equal(messageContainer.classList.contains('game-over'), false);
});

test('losing announces the loss in the status region and keeps the visible message', () => {
  const { actuator, messageContainer, statusContainer } = fixture({ withStatus: true });
  assert.equal(statusContainer.textContent, '', 'starts as an empty region');

  actuator.message(false);

  assert.equal(statusContainer.textContent, 'Game over!');
  assert.equal(messageContainer.getElementsByTagName('p')[0].textContent, 'Game over!');
  assert.equal(messageContainer.classList.contains('game-over'), true);
  assert.equal(messageContainer.classList.contains('game-won'), false);
});

test('clearing removes the announcement and supports announcing a new result afterward', () => {
  const { actuator, messageContainer, statusContainer } = fixture({ withStatus: true });
  actuator.message(true);
  assert.equal(statusContainer.textContent, 'You win!');

  actuator.continueGame();
  assert.equal(statusContainer.textContent, '', 'the stale message is cleared');
  assert.equal(messageContainer.classList.contains('game-won'), false);
  assert.equal(messageContainer.classList.contains('game-over'), false);

  // A fresh loss after clearing is announced again.
  actuator.message(false);
  assert.equal(statusContainer.textContent, 'Game over!');

  // And a restart after that loss clears once more.
  actuator.clearMessage();
  assert.equal(statusContainer.textContent, '');
});

test('missing status region still updates the visible overlay without throwing', () => {
  const { actuator, messageContainer, statusContainer } = fixture({ withStatus: false });
  assert.equal(statusContainer, null);

  assert.doesNotThrow(() => actuator.message(true));
  assert.equal(messageContainer.getElementsByTagName('p')[0].textContent, 'You win!');
  assert.equal(messageContainer.classList.contains('game-won'), true);

  assert.doesNotThrow(() => actuator.continueGame());
  assert.equal(messageContainer.classList.contains('game-won'), false);

  assert.doesNotThrow(() => actuator.message(false));
  assert.equal(messageContainer.getElementsByTagName('p')[0].textContent, 'Game over!');
  assert.equal(messageContainer.classList.contains('game-over'), true);
});
