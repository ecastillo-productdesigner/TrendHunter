'use strict';

// Live CSS hover/focus previews, without triggering product actions or navigation.
document.addEventListener('click', event => {
  if (!event.target.closest('.ds-button-canvas, [data-ds-hover-preview]')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

const accountExample = document.getElementById('ds-account-drawer');
const accountExampleTrigger = document.querySelector('[data-ds-account-open]');
if (accountExample) import('../account-menu.js?v=2').then(({ installAccountMenu }) => installAccountMenu(accountExample));
accountExampleTrigger?.addEventListener('click', () => {
  accountExample.showModal();
  accountExampleTrigger.setAttribute('aria-expanded', 'true');
});
accountExample?.querySelector('.drawer-close').addEventListener('click', () => accountExample.close());
accountExample?.querySelector('[data-ds-account-dismiss]').addEventListener('click', () => accountExample.close());
accountExample?.addEventListener('close', () => accountExampleTrigger.setAttribute('aria-expanded', 'false'));
accountExample?.addEventListener('click', event => {
  const box = accountExample.getBoundingClientRect();
  if (event.target === accountExample && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom)) accountExample.close();
});

const themeButton = document.getElementById('ds-theme');
const searchInput = document.getElementById('ds-search');
const categoryFilter = document.getElementById('ds-filter');
const tableBody = document.getElementById('ds-token-rows');
const countLabel = document.getElementById('ds-result-count');
let designTokens = [];
let copyTimeout;

function activeValue(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function renderTokens() {
  const query = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;
  const visible = designTokens.filter(token => (!category || token.group === category)
    && `${token.name} ${token.default} ${token.light} ${token.group} ${activeValue(token.name)}`.toLowerCase().includes(query));
  tableBody.replaceChildren();
  const fragment = document.createDocumentFragment();
  for (const token of visible) {
    const row = document.createElement('tr');
    const nameCell = document.createElement('td');
    const code = document.createElement('code');
    code.textContent = token.name;
    const group = document.createElement('span');
    group.className = 'ds-token-group';
    group.textContent = token.group;
    nameCell.append(code, group);
    row.append(nameCell);
    for (const value of [token.default, token.light, activeValue(token.name)]) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    const action = document.createElement('td');
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'ds-copy';
    copy.dataset.copy = token.name;
    copy.textContent = 'Copy';
    copy.setAttribute('aria-label', `Copy ${token.name}`);
    action.append(copy);
    row.append(action);
    fragment.append(row);
  }
  tableBody.append(fragment);
  countLabel.textContent = `${visible.length} of ${designTokens.length} tokens`;
  document.getElementById('ds-empty').hidden = visible.length !== 0;
}

function updateThemeValues() {
  for (const value of document.querySelectorAll('[data-value]')) {
    value.textContent = activeValue(value.dataset.value);
  }
  renderTokens();
}

themeButton.addEventListener('click', () => {
  const light = document.documentElement.dataset.theme !== 'light';
  if (light) document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  themeButton.textContent = light ? 'Dark theme' : 'Light theme';
  themeButton.setAttribute('aria-pressed', String(light));
  updateThemeValues();
});

document.addEventListener('click', async event => {
  const copy = event.target.closest('[data-copy], [data-copy-value]');
  if (!copy) return;
  try {
    await navigator.clipboard.writeText(copy.dataset.copyValue || `var(${copy.dataset.copy})`);
    const status = document.getElementById('ds-copy-status');
    status.textContent = `Copied ${copy.dataset.copyValue || copy.dataset.copy}`;
    status.hidden = false;
    clearTimeout(copyTimeout);
    copyTimeout = setTimeout(() => { status.hidden = true; }, 2000);
  } catch {
    const status = document.getElementById('ds-copy-status');
    status.textContent = copy.dataset.copyValue ? `Copy this color: ${copy.dataset.copyValue}` : `Copy this token: ${copy.dataset.copy}`;
    status.hidden = false;
  }
});

searchInput.addEventListener('input', () => { document.getElementById('ds-inventory').open = true; renderTokens(); });
categoryFilter.addEventListener('change', () => { document.getElementById('ds-inventory').open = true; renderTokens(); });
document.querySelector('[data-ds-view-votes]')?.addEventListener('click', event => {
  const otherVotes = document.getElementById('ds-other-votes');
  otherVotes.hidden = false;
  event.currentTarget.remove();
  if (event.detail === 0) otherVotes.querySelector('a')?.focus({ preventScroll: true });
}, { once: true });
window.addEventListener('resize', updateThemeValues);
for (const group of document.querySelectorAll('[data-ds-profile-filters]')) {
  group.addEventListener('click', event => {
    const selected = event.target.closest('button');
    if (!selected) return;
    for (const button of group.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button === selected));
  });
}

const navLinks = [...document.querySelectorAll('.ds-nav a')];
const guideSections = [...document.querySelectorAll('.ds-main > section[id]')];
let sectionFrame;
function updateCurrentSection() {
  sectionFrame = undefined;
  // Mobile zoom and keyboard dismissal can offset the visible viewport. Use its
  // reading edge rather than a fixed IntersectionObserver strip in layout space.
  const readingEdge = (window.visualViewport?.offsetTop || 0)
    + document.querySelector('.ds-header').getBoundingClientRect().height
    + document.querySelector('.ds-nav').getBoundingClientRect().height + 25;
  let current = guideSections[0];
  for (const section of guideSections) {
    if (section.getBoundingClientRect().top <= readingEdge) current = section;
  }
  for (const link of navLinks) {
    if (link.hash === `#${current?.id}`) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
function scheduleCurrentSection() {
  sectionFrame ??= requestAnimationFrame(updateCurrentSection);
}
window.addEventListener('scroll', scheduleCurrentSection, { passive: true });
window.addEventListener('resize', scheduleCurrentSection);
window.addEventListener('hashchange', scheduleCurrentSection);
window.visualViewport?.addEventListener('scroll', scheduleCurrentSection, { passive: true });
document.fonts.ready.then(scheduleCurrentSection);
scheduleCurrentSection();

fetch('tokens.json')
  .then(response => {
    if (!response.ok) throw new Error('Token inventory is unavailable');
    return response.json();
  })
  .then(data => {
    designTokens = data.tokens;
    for (const category of [...new Set(designTokens.map(token => token.group))].sort()) {
      const option = document.createElement('option');
      option.value = category;
      option.textContent = category;
      categoryFilter.append(option);
    }
    updateThemeValues();
  })
  .catch(() => { countLabel.textContent = 'Token inventory could not load. Refresh this page to try again.'; });

// This isolated comparison example never writes to the reader's real prototype calls.
const comparisonExample = document.querySelector('[data-ds-comparison="pending"]');
comparisonExample?.addEventListener('click', event => {
  const start = event.target.closest('[data-ds-profile-make-call]');
  const choices = comparisonExample.querySelector('.profile-call-choices');
  if (start) {
    const expanded = start.getAttribute('aria-expanded') === 'true';
    start.setAttribute('aria-expanded', String(!expanded));
    start.textContent = expanded ? 'Make your call' : 'Cancel';
    choices.hidden = expanded;
    if (!expanded) choices.querySelector('button').focus({ preventScroll: true });
    return;
  }
  const vote = event.target.closest('[data-ds-profile-call]');
  if (!vote) return;
  const call = vote.dataset.dsProfileCall;
  const comparison = comparisonExample.querySelector('.profile-call-comparison');
  comparison.dataset.readerCall = call;
  comparison.innerHTML = `<span class="prediction-badge prediction-badge--${call} profile-reader-badge"><span class="prediction-badge-icon" aria-hidden="true"></span>You’re ${call}</span>`;
  choices.remove();
  comparisonExample.querySelector('.prediction-result-more').focus({ preventScroll: true });
});

// Filter the complete icon catalog without changing product state.
const iconSearch = document.getElementById('ds-icon-search');
iconSearch?.addEventListener('input', () => {
  const query = iconSearch.value.trim().toLowerCase();
  let matches = 0;
  document.querySelectorAll('[data-icon-search]').forEach(item => {
    item.hidden = !item.dataset.iconSearch.toLowerCase().includes(query);
    if (!item.hidden) matches++;
  });
  document.querySelectorAll('.ds-icon-group').forEach(group => {
    group.hidden = ![...group.querySelectorAll('.ds-icon-family')].some(item => !item.hidden);
  });
  document.getElementById('ds-icon-empty').hidden = matches !== 0;
  document.querySelectorAll('[data-ds-icon-inventory]').forEach(section => {
    const hasMatches = [...section.querySelectorAll('[data-icon-search]')].some(item => !item.hidden);
    section.hidden = Boolean(query) && !hasMatches;
    if (query && hasMatches) section.open = true;
  });
});

const buttonSearch = document.getElementById('ds-button-search');
buttonSearch?.addEventListener('input', () => {
 const query=buttonSearch.value.trim().toLowerCase(); let count=0;
 document.querySelectorAll('[data-button-search]').forEach(item=>{item.hidden=!item.dataset.buttonSearch.toLowerCase().includes(query);if(!item.hidden)count++;});
 document.getElementById('ds-button-empty').hidden=count!==0;
});

document.querySelector('[data-ds-replay-comparison]')?.addEventListener('click',event=>{event.currentTarget.closest('#profile-call-comparison').querySelectorAll('.prediction-results-list').forEach(playComparisonEntrance);});
