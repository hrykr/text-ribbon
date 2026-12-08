import { formatCount } from './i18n.js';

let words = [];
let characters = 0;
let firstActive = 0;
let lastActive = -1;

export function showDocument(parts) {
  const view = document.getElementById('document-view');
  const fragment = document.createDocumentFragment();
  words = [];
  firstActive = 0;
  lastActive = -1;

  let block;
  let previousKind;
  for (const { text, kind, paragraph } of parts) {
    if (!block || paragraph || kind !== previousKind) {
      block = document.createElement(kind === 'heading' ? 'h2' : 'p');
      block.className = kind;
      fragment.append(block);
    }
    for (const token of text.split(' ')) {
      const word = document.createElement('span');
      word.textContent = token;
      if (block.lastChild) block.append(' ');
      block.append(word);
      words.push(word);
    }
    previousKind = kind;
  }
  view.replaceChildren(fragment);
  characters = parts.reduce((sum, part) => sum + Array.from(part.text).length, parts.length - 1);
  renderStats();
  document.getElementById('document-panel').hidden = false;
  view.scrollTop = 0;
}

export function renderStats() {
  document.getElementById('document-stats').textContent =
    formatCount(words.length, 'word') + ' · ' + formatCount(characters, 'character');
}

export function highlightPassage(first, middle, last) {
  if (first === firstActive && last === lastActive) return;

  for (let i = firstActive; i <= lastActive; i++) {
    if (i < first || i > last) words[i].classList.remove('in-ribbon');
  }
  for (let i = first; i <= last; i++) {
    if (i < firstActive || i > lastActive) words[i].classList.add('in-ribbon');
  }
  firstActive = first;
  lastActive = last;

  const view = document.getElementById('document-view');
  const bounds = view.getBoundingClientRect();
  const active = words[middle].getBoundingClientRect();
  if (active.top < bounds.top || active.bottom > bounds.bottom) {
    view.scrollTop += (active.top + active.bottom - bounds.top - bounds.bottom) / 2;
  }
}
