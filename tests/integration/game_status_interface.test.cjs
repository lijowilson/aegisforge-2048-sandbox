const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');

const browser = require('../browser.cjs');

const pagePath = path.resolve(__dirname, '../../index.html');
const page = fs.readFileSync(pagePath, 'utf8');
const actuatorPath = path.resolve(__dirname, '../../js/html_actuator.js');
const actuatorCode = fs.readFileSync(actuatorPath, 'utf8');

// Extract the real game-status element and the real game-message element from
// the page markup, so the test exercises the shipped structure and attributes.
function pageElement(className) {
  const pattern = new RegExp(
    '<div class="' + className + '"[^>]*>' +
    '((?:[\\s\\S]*?<\\/div>\\s*)*)</div>'
  );
  const match = page.match(pattern);
  assert.ok(match, 'index.html should contain a .' + className + ' element');
  return match[0];
}

// Inner HTML of the first matching div, using balanced div nesting.
function pageElementInner(html, className) {
  const start = html.match(new RegExp('<div class="' + className + '"[^>]*>'));
  assert.ok(start, 'index.html should contain a .' + className + ' element');
  let index = start.index + start[0].length;
  let depth = 1;
  const innerStart = index;
  while (index < html.length && depth > 0) {
    const nextOpen = html.indexOf('<div', index);
    const nextClose = html.indexOf('</div>', index);
    if (nextClose === -1) break;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth++;
      index = nextOpen + 4;
    } else {
      depth--;
      if (depth === 0) return html.slice(innerStart, nextClose);
      index = nextClose + 6;
    }
  }
  return null;
}

function parseAttributes(html) {
  const attrs = {};
  const re = /([a-zA-Z-]+)="([^"]*)"/g;
  let m;
  while ((m = re.exec(html)) !== null) attrs[m[1]] = m[2];
  return attrs;
}

function makeElement(html, tagName) {
  const classes = new Set();
  return {
    tagName: (tagName || 'DIV').toUpperCase(),
    attributes: parseAttributes(html),
    textContent: '',
    children: [],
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
      return child;
    },
  };
}

function documentFromRealMarkup() {
  const statusHtml = pageElement('game-status');
  const messageHtml = pageElement('game-message');
  const messageContainer = makeElement(messageHtml, 'DIV');
  messageContainer.appendChild(makeElement('<p></p>', 'P'));
  const statusContainer = makeElement(statusHtml, 'DIV');
  const map = {
    '.game-status': statusContainer,
    '.game-message': messageContainer,
    '.tile-container': makeElement('<div class="tile-container">', 'DIV'),
    '.score-container': makeElement('<div class="score-container">', 'DIV'),
    '.best-container': makeElement('<div class="best-container">', 'DIV'),
  };
  const document = {
    querySelector(selector) { return map[selector] || null; },
    getElementById(id) { return id === 'moves-counter' ? makeElement('<div>', 'DIV') : null; },
  };
  const context = vm.createContext({ document, window: {} });
  context.window = context;
  vm.runInContext(actuatorCode, context, { filename: actuatorPath });
  const actuator = new context.HTMLActuator();
  return { actuator, statusContainer, messageContainer };
}

test('index.html marks the status region nonvisual, polite, atomic and outside the hidden overlay', () => {
  const statusHtml = pageElement('game-status');
  const attrs = parseAttributes(statusHtml);
  assert.equal(attrs.role, 'status');
  assert.equal(attrs['aria-live'], 'polite');
  assert.equal(attrs['aria-atomic'], 'true');
  const statusInner = pageElementInner(page, 'game-status');
  assert.equal(statusInner.trim(), '', 'the status region starts empty');

  // The status region must not live inside the hidden result overlay.
  const messageInner = pageElementInner(page, 'game-message');
  assert.equal(messageInner.includes('game-status'), false,
    'the status region must be outside the .game-message overlay');
  assert.ok(page.indexOf(statusHtml) < page.indexOf(messageInner),
    'the status region is a sibling preceding the result overlay');
});

test('real markup and rendering code announce a win, clear it and then announce a loss', () => {
  const { actuator, statusContainer, messageContainer } = documentFromRealMarkup();
  assert.equal(statusContainer.textContent, '', 'starts empty so nothing stale is announced');

  actuator.message(true);
  assert.equal(statusContainer.textContent, 'You win!');
  assert.equal(messageContainer.getElementsByTagName('p')[0].textContent, 'You win!');
  assert.equal(messageContainer.classList.contains('game-won'), true);

  actuator.continueGame();
  assert.equal(statusContainer.textContent, '', 'continuing clears the stale win announcement');
  assert.equal(messageContainer.classList.contains('game-won'), false);
  assert.equal(messageContainer.classList.contains('game-over'), false);

  actuator.message(false);
  assert.equal(statusContainer.textContent, 'Game over!');
  assert.equal(messageContainer.getElementsByTagName('p')[0].textContent, 'Game over!');
  assert.equal(messageContainer.classList.contains('game-over'), true);

  actuator.clearMessage();
  assert.equal(statusContainer.textContent, '', 'starting over clears the stale loss announcement');
});

test('the real page markup loads in the offline browser harness without a network dependency', () => {
  const { context: app } = browser(false, true);
  const map = {
    '.game-status': makeElement(pageElement('game-status'), 'DIV'),
    '.game-message': (() => {
      const container = makeElement(pageElement('game-message'), 'DIV');
      container.appendChild(makeElement('<p></p>', 'P'));
      return container;
    })(),
    '.tile-container': makeElement('<div>', 'DIV'),
    '.score-container': makeElement('<div>', 'DIV'),
    '.best-container': makeElement('<div>', 'DIV'),
  };
  const document = {
    querySelector(selector) { return map[selector] || null; },
    getElementById(id) { return id === 'moves-counter' ? makeElement('<div>', 'DIV') : null; },
  };
  const context = vm.createContext({ document, window: {}, requestAnimationFrame: cb => cb() });
  context.window = context;
  vm.runInContext(actuatorCode, context, { filename: actuatorPath });
  const actuator = new context.HTMLActuator();
  assert.equal(typeof actuator.message, 'function');
  assert.ok(app);
});
