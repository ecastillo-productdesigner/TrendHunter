'use strict';

// Local Motion specimen: no subscription, storage write or request is made.
const buttonLoadingExample = document.querySelector('[data-ds-button-loading]');
if (buttonLoadingExample) {
  const button = buttonLoadingExample.querySelector('[data-ds-loading-button]');
  const rings = button.querySelector('.button-loading-rings');
  const label = button.querySelector('[data-ds-loading-label]');
  const status = buttonLoadingExample.querySelector('[data-ds-loading-status]');
  const reducedMotion = buttonLoadingExample.querySelector('[data-ds-loading-reduced]');
  const showLoading = () => {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    rings.removeAttribute('hidden');
    label.textContent = 'Adding…';
    status.textContent = 'Adding to your stack (preview). Complete request to finish.';
  };
  button.addEventListener('click', showLoading);
  buttonLoadingExample.querySelector('[data-ds-loading-replay]').addEventListener('click', showLoading);
  buttonLoadingExample.querySelector('[data-ds-loading-complete]').addEventListener('click', () => {
    rings.setAttribute('hidden', '');
    button.setAttribute('aria-busy', 'false');
    label.textContent = 'Add to stack';
    button.disabled = false;
    status.textContent = 'Added to your stack (preview). The rings stop as soon as the request completes.';
  });
  reducedMotion.addEventListener('click', () => {
    const reduced = reducedMotion.getAttribute('aria-pressed') !== 'true';
    reducedMotion.setAttribute('aria-pressed', String(reduced));
    buttonLoadingExample.dataset.reducedMotion = String(reduced);
  });
}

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
    && `${DSTokenHandoff.searchText(token)} ${activeValue(token.name)}`.toLowerCase().includes(query));
  tableBody.replaceChildren();
  const fragment = document.createDocumentFragment();
  for (const token of visible) {
    const row = document.createElement('tr');
    const nameCell = document.createElement('td');
    const copy = document.createElement('button');
    copy.type = 'button'; copy.className = 'ds-copy'; copy.dataset.copy = token.name;
    copy.textContent = 'Copy CSS'; copy.setAttribute('aria-label', `Copy CSS reference var(${token.name})`);
    nameCell.append(DSTokenHandoff.nameControl(token.name), copy, DSTokenHandoff.usage(token));
    row.append(nameCell);
    for (const value of token.kind === 'shared' ? [token.resolvedDark, token.resolvedLight, activeValue(token.name)] : ['See scope', 'See scope', token.kind === 'runtime' ? 'Runtime parameter' : 'Component-scoped']) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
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
  const copy = event.target.closest('[data-copy], [data-copy-value], [data-copy-name], [data-copy-text], [data-copy-all-tokens]');
  if (!copy) return;
  const value = copy.hasAttribute('data-copy-all-tokens') ? designTokens.map(token => token.name).join('\n') : copy.dataset.copyText ?? copy.dataset.copyName ?? copy.dataset.copyValue ?? `var(${copy.dataset.copy})`;
  const message = copy.hasAttribute('data-copy-all-tokens') ? 'Copied all token names' : copy.hasAttribute('data-copy-text') ? 'Copied developer reference' : `Copied ${value}`;
  try {
    await navigator.clipboard.writeText(value);
    const status = document.getElementById('ds-copy-status');
    status.textContent = message;
    status.hidden = false;
    clearTimeout(copyTimeout);
    copyTimeout = setTimeout(() => { status.hidden = true; }, 2000);
  } catch {
    DSTokenHandoff.fallback(value);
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

fetch('tokens.json', { cache: 'no-store' })
  .then(response => {
    if (!response.ok) throw new Error('Token inventory is unavailable');
    return response.json();
  })
  .then(data => {
    designTokens = data.tokens;
    DSTokenHandoff.init(data);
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
