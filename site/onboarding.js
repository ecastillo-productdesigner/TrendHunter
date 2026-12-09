import { FEED_URL, articleUrl } from './onboarding-destinations.js';
import { aboutYouQuestionMarkup } from './about-you-question.js?v=1';
import { TOPICS, STEPS, cleanDraft, readOnboardingDraft, saveOnboardingDraft, completeOnboarding, onboardingSelectionCount, skipOnboardingStep, onboardingQuestion, onboardingMoreQuestion, onboardingSteps, readOnboardingRoute, onboardingStepHash } from './onboarding-state.js?v=main-onboarding-12';
import { onboardingHunts, onboardingArticles } from './onboarding-hunts.js?v=main-onboarding-12';

const app = document.querySelector('[data-onboarding]');
const progress = document.querySelector('[data-onboarding-progress]');
const back = document.querySelector('[data-onboarding-back]');
const heading = document.querySelector('#onboarding-heading');
const subtitle = document.querySelector('[data-onboarding-subtitle]');
const choices = document.querySelector('[data-onboarding-choices]');
const next = document.querySelector('[data-onboarding-next]');
const skip = document.querySelector('[data-onboarding-skip]');
const note = document.querySelector('[data-onboarding-note]');
const status = document.querySelector('[data-onboarding-status]');
const error = document.querySelector('[data-onboarding-error]');
// Storage access can be restricted. Keep the selection UI usable and report a failed final save.
let storage, session;
try { storage = localStorage; session = sessionStorage; } catch {}
const draft = readOnboardingDraft(storage, session);
const escapeText = text => String(text).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
let furthest = Math.max(0, STEPS.indexOf(readOnboardingRoute(location.hash).step));
let step = 'topics';
let editingReview = false;
let finishing = false;
const labels = { topics: 'Your interests', 'about-you': 'About you', 'more-about-you': 'More about you', 'suggested-hunts': 'Suggested Hunts' };
const isQuestionStep = value => ['about-you', 'more-about-you'].includes(value);
const questionForStep = value => value === 'more-about-you' ? onboardingMoreQuestion(draft.topics) : onboardingQuestion(draft.topics);
const topicTile = topic => `<button class="topic-tile" type="button" data-topic="${topic.id}" data-choice="topics" data-value="${topic.id}" aria-pressed="${draft.topics.includes(topic.id)}"><span class="topic-icon" aria-hidden="true">${topic.icon}</span><span class="topic-label">${escapeText(topic.name)}</span></button>`;
function syncChoices() {
  for (const button of choices.querySelectorAll('[data-choice]')) button.setAttribute('aria-pressed', String(draft[button.dataset.choice].includes(button.dataset.value)));
  for (const button of choices.querySelectorAll('[data-about-you-answer]')) button.setAttribute('aria-pressed', String(draft.answers[button.dataset.aboutYouAnswer] === button.value));
  if (step === 'suggested-hunts') return;
  const count = onboardingSelectionCount(draft, step);
  next.disabled = count === 0;
  if (isQuestionStep(step)) {
    status.textContent = count ? `Answer selected. Continue to ${step === 'about-you' ? 'More about you' : 'Suggested Hunts'}.` : 'Choose one answer, or skip this question.';
    return;
  }
  const noun = step === 'topics' ? 'topic' : 'collection';
  status.textContent = `${count} ${noun}${count === 1 ? '' : 's'} selected`;
}
function huntQuestionLabel(question) {
  const [firstWord] = question.split(' ');
  return `<span class="onboarding-hunt-label"><span class="onboarding-hunt-lead"><span class="answers-sparkle" aria-hidden="true"></span>${escapeText(firstWord)}</span>${escapeText(question.slice(firstWord.length))}</span>`;
}
function suggestedHunts() {
  const articles = `<section class="onboarding-suggestions-section onboarding-articles-section" aria-labelledby="onboarding-articles-heading"><h2 class="onboarding-suggestions-heading" id="onboarding-articles-heading">Try these articles</h2><ul class="onboarding-articles changing-collection-story-list">${onboardingArticles(draft).map(story => `<li><a class="changing-collection-story-link" data-onboarding-article href="${escapeText(articleUrl(story.href))}"><img class="changing-collection-story-image" src="${escapeText(story.image)}" alt="" width="48" height="48" loading="lazy" decoding="async"><span class="changing-collection-story-title">${escapeText(story.title)}</span></a></li>`).join('')}</ul></section>`;
  const hunts = `<section class="onboarding-suggestions-section onboarding-hunts-section" aria-labelledby="onboarding-hunts-heading"><h2 class="onboarding-suggestions-heading" id="onboarding-hunts-heading">Or start with a question</h2><ul class="onboarding-hunts" aria-label="Suggested hunts">${onboardingHunts(draft).map(hunt => `<li><a class="answers-suggestion" data-onboarding-hunt href="${escapeText(hunt.href)}">${huntQuestionLabel(hunt.question)}</a></li>`).join('')}</ul></section>`;
  return articles + hunts;
}
function render({ focus = true } = {}) {
  ({ step, editingReview } = readOnboardingRoute(location.hash));
  if (isQuestionStep(step) && !questionForStep(step)) {
    location.replace(onboardingStepHash('suggested-hunts'));
    return;
  }
  const canonicalHash = onboardingStepHash(step, { editingReview });
  if (location.hash !== canonicalHash) history.replaceState(null, '', canonicalHash);
  const steps = onboardingSteps(draft.topics);
  const index = steps.indexOf(step);
  furthest = Math.max(furthest, editingReview ? STEPS.length - 1 : STEPS.indexOf(step));
  app.dataset.step = step;
  const previous = steps[index - 1];
  back.hidden = step === 'topics';
  back.href = editingReview ? '#suggested-hunts' : onboardingStepHash(previous || 'topics');
  back.setAttribute('aria-label', editingReview ? 'Back to Suggested Hunts' : index ? `Back to ${labels[previous]}` : 'Back');
  progress.innerHTML = STEPS.map((item, position) => {
    const current = item === step;
    const passed = position < STEPS.indexOf(step);
    const complete = passed && onboardingSelectionCount(draft, item) > 0;
    const skipped = passed && !complete;
    const state = current ? 'current' : complete ? 'complete' : skipped ? 'skipped' : 'upcoming';
    const description = current ? 'Current step' : complete ? 'Completed' : skipped ? 'Skipped' : 'Upcoming step';
    const disabled = position > furthest || (isQuestionStep(item) && !questionForStep(item));
    return `<li data-state="${state}" data-complete="${complete}"><button type="button" class="onboarding-step" data-step="${item}" ${disabled ? 'disabled' : ''} ${current ? 'aria-current="step"' : ''} data-complete="${complete}" aria-label="${labels[item]}, ${description}"><span class="onboarding-step-node" aria-hidden="true">${complete ? '<span class="onboarding-progress-check"></span>' : position + 1}</span><span class="onboarding-step-label">${labels[item]}</span></button></li>`;
  }).join('');
  const copy = {
    topics: ['Pick the topics you’re curious about', ''],
    'about-you': ['Make this Hunt a Little More About You', ''],
    'more-about-you': ['Make this Hunt a Little More About You', ''],
    'suggested-hunts': ['Start with a hunt', ''],
  }[step];
  [heading.textContent, subtitle.textContent] = copy;
  subtitle.hidden = !copy[1];
  progress.closest('nav').hidden = false;
  skip.hidden = step === 'suggested-hunts';
  skip.textContent = 'Skip';
  note.hidden = true;
  document.querySelector('[data-onboarding-secondary]').hidden = step === 'suggested-hunts';
  error.hidden = true;
  next.textContent = step === 'suggested-hunts' ? 'Take me to the Feed' : 'Continue';
  next.hidden = false;
  next.disabled = false;
  choices.className = `onboarding-choices onboarding-choices--${step}`;
  if (step === 'topics') choices.innerHTML = `<div class="topic-grid" role="group" aria-label="Choose topics">${TOPICS.map(topic => topicTile(topic)).join('')}</div>`;
  else if (isQuestionStep(step)) {
    const question = questionForStep(step);
    choices.innerHTML = aboutYouQuestionMarkup(question, draft.answers[question.id]);
  }
  else { choices.innerHTML = suggestedHunts(); status.textContent = 'Open an article, choose one of four suggested hunts, or continue to your feed.'; }
  syncChoices();
  if (focus) { (isQuestionStep(step) ? choices.querySelector('legend') : heading).focus({ preventScroll: true }); app.scrollIntoView({ block: 'start' }); }
}
function advance() {
  saveOnboardingDraft(draft, session);
  const steps = onboardingSteps(draft.topics);
  // Review edits revisit unanswered question pages without repeating a saved answer.
  const pending = ['about-you', 'more-about-you'].find(item => steps.includes(item)
    && STEPS.indexOf(item) > STEPS.indexOf(step) && !onboardingSelectionCount(draft, item));
  const destination = editingReview ? pending || 'suggested-hunts' : steps[Math.min(steps.indexOf(step) + 1, steps.length - 1)];
  location.hash = onboardingStepHash(destination, { editingReview: editingReview && destination !== 'suggested-hunts' });
}
choices.addEventListener('click', event => {
  const hunt = event.target.closest('[data-onboarding-hunt], [data-onboarding-article]');
  if (hunt) {
    if (!completeOnboarding(draft, storage, session)) {
      event.preventDefault();
      error.textContent = 'Your choices could not be saved. Please try again.';
      error.hidden = false;
    }
    return;
  }
  const answer = event.target.closest('[data-about-you-answer]');
  if (answer) {
    const question = answer.dataset.aboutYouAnswer;
    if (draft.answers[question] === answer.value) delete draft.answers[question];
    else draft.answers[question] = answer.value;
    Object.assign(draft, cleanDraft(draft));
    saveOnboardingDraft(draft, session);
    syncChoices();
    return;
  }
  const button = event.target.closest('[data-choice]');
  if (!button) return;
  const values = new Set(draft[button.dataset.choice]);
  if (values.has(button.dataset.value)) values.delete(button.dataset.value); else values.add(button.dataset.value);
  draft[button.dataset.choice] = [...values];
  // A different interest group must not inherit an answer to another question.
  Object.assign(draft, cleanDraft(draft));
  saveOnboardingDraft(draft, session);
  syncChoices();
});
progress.addEventListener('click', event => {
  const button = event.target.closest('[data-step]');
  if (button && !button.disabled) { saveOnboardingDraft(draft, session); location.hash = onboardingStepHash(button.dataset.step, { editingReview }); }
});
skip.addEventListener('click', () => {
  Object.assign(draft, skipOnboardingStep(draft, step));
  advance();
});
document.querySelector('[data-onboarding-form]').addEventListener('submit', event => {
  event.preventDefault();
  if (next.disabled) return;
  if (step !== 'suggested-hunts') { advance(); return; }
  if (finishing) return;
  if (!completeOnboarding(draft, storage, session, { keepDraft: true })) {
    error.textContent = 'Your choices could not be saved. Please try again.';
    error.hidden = false;
    return;
  }
  finishing = true;
  next.disabled = true;
  window.navigateWithAccountSetup(FEED_URL, { minimumDuration: 8000 });
});
window.addEventListener('hashchange', () => render());
render({ focus: false });
window.addEventListener('pageshow', event => { if (event.persisted) { finishing = false; render({ focus: false }); } });

window.addEventListener('onboarding-setup-cancel', () => { finishing = false; render({ focus: false }); next.focus(); });
