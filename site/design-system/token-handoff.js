'use strict';

// Developer documentation only. Product styles remain in feed.css.
window.DSTokenHandoff = (() => {
  let tokenMap = new Map();
  let handoff;

  function button(label, attribute, value, ariaLabel = label) {
    const element = document.createElement('button');
    element.type = 'button'; element.className = 'ds-copy'; element.textContent = label;
    element.dataset[attribute] = value; element.setAttribute('aria-label', ariaLabel);
    return element;
  }

  function nameControl(name) {
    const element = button('', 'copyName', name, `Copy token name ${name}`);
    element.className = 'ds-token-name';
    const code = document.createElement('code'); code.textContent = name; element.append(code);
    element.title = `Copy ${name}`;
    return element;
  }

  function enhanceNames(root = document) {
    for (const code of root.querySelectorAll('code')) {
      if (code.closest('button, a, summary, label, pre, .ds-token-spec')) continue;
      const match = code.textContent.trim().match(/^(?:var\()?((?:--)[\w-]+)\)?$/);
      if (!match || !tokenMap.has(match[1])) continue;
      const name = match[1], parent = code.parentElement;
      const control = nameControl(name);
      code.replaceWith(control);
      const existing = [...parent.querySelectorAll(':scope > [data-copy]')].find(element => element.dataset.copy === name);
      if (existing) {
        existing.textContent = 'Copy CSS'; existing.setAttribute('aria-label', `Copy CSS reference var(${name})`);
      } else {
        control.after(button('Copy CSS', 'copy', name, `Copy CSS reference var(${name})`));
      }
    }
  }

  function scopeDetails(token) {
    const details = document.createElement('details'); details.className = 'ds-token-context';
    const summary = document.createElement('summary');
    summary.textContent = token.kind === 'runtime' ? 'Runtime context' : `Scope and overrides (${token.scopes.length})`;
    details.append(summary);
    for (const scope of token.scopes) {
      const paragraph = document.createElement('p');
      const selector = document.createElement('code'); selector.textContent = [...scope.conditions, scope.selector].join(' · ');
      const value = document.createElement('code'); value.textContent = scope.value;
      paragraph.append(selector, document.createElement('br'), value); details.append(paragraph);
    }
    if (token.kind === 'runtime') {
      const paragraph = document.createElement('p');
      paragraph.textContent = `Set by component JavaScript${token.runtimeSources?.length ? ` in ${token.runtimeSources.join(', ')}` : ''}. This is a runtime parameter, not a shared visual default.`;
      details.append(paragraph);
    }
    return details;
  }

  function usage(token) {
    const fragment = document.createDocumentFragment();
    const label = document.createElement('span'); label.className = 'ds-token-group';
    label.textContent = `${token.group} · ${token.kind === 'shared' ? 'Shared token' : token.kind === 'scoped' ? 'Component-scoped value' : 'Runtime parameter'}`;
    fragment.append(label);
    if (token.usedBy?.length) {
      const details = document.createElement('details'); details.className = 'ds-token-context';
      const summary = document.createElement('summary'); summary.textContent = `Used in ${token.usedBy.length} references`;
      details.append(summary);
      details.addEventListener('toggle', () => {
        if (!details.open || details.dataset.ready) return;
        const list = document.createElement('ul');
        for (const use of token.usedBy) {
          const item = document.createElement('li'), link = document.createElement('a');
          link.href = `#${use.anchor}`; link.textContent = use.label; item.append(link); list.append(item);
        }
        details.append(list); details.dataset.ready = 'true';
      });
      fragment.append(details);
    }
    if (token.scopes?.length || token.kind === 'runtime') fragment.append(scopeDetails(token));
    return fragment;
  }

  function searchText(token) {
    return [token.name, token.name.replaceAll('-', ' '), token.default, token.light, token.resolvedDark, token.resolvedLight, token.group, token.kind,
      token.name.startsWith('--type-weight-') ? 'font weight' : '',
      ...(token.selectors || []),
      ...(token.usedBy || []).map(use => use.label),
      ...(token.scopes || []).map(scope => `${scope.selector} ${scope.conditions.join(' ')} ${scope.value}`)].join(' ');
  }

  async function renderSpec(details) {
    if (!details.open || details.dataset.ready) return;
    details.dataset.ready = 'loading';
    const target = details.querySelector('.ds-token-spec-body');
    try {
      handoff ||= fetch('handoff.json', { cache: 'no-store' }).then(response => {
        if (!response.ok) throw new Error('Source references could not load');
        return response.json();
      }).catch(error => { handoff = undefined; throw error; });
      const data = await handoff;
      const entry = data.entries.find(entry => entry.id === details.dataset.tokenSpec);
      if (!entry) throw new Error('Component reference is missing');
      target.replaceChildren();
      const note = document.createElement('p');
      note.textContent = 'Copy names for a design brief, or CSS references for implementation. Values show shared defaults; component-specific overrides retain their selectors and viewport conditions below.';
      target.append(note);
      const actions = document.createElement('div'); actions.className = 'ds-token-downloads';
      actions.append(button('Copy token list', 'copyText', entry.tokens.join('\n'), `Copy ${entry.label} token names`));
      if (entry.rules.length) actions.append(button('Copy related CSS', 'copyText', entry.rules.map(index => data.rules[index].css).join('\n\n'), `Copy related source CSS for ${entry.label}`));
      target.append(actions);
      const list = document.createElement('ul'); list.className = 'ds-component-token-list';
      for (const name of entry.tokens) {
        const token = tokenMap.get(name); if (!token) continue;
        const item = document.createElement('li'), identity = document.createElement('div');
        identity.append(nameControl(name), button('Copy CSS', 'copy', name, `Copy CSS reference var(${name})`));
        const value = document.createElement('p');
        value.textContent = token.kind === 'shared' ? `Dark: ${token.resolvedDark} · Light: ${token.resolvedLight}` : token.kind === 'scoped' ? 'Component-scoped value. Keep its selector and conditions.' : 'Set at runtime by the component.';
        item.append(identity, value);
        if (token.scopes.length || token.kind === 'runtime') item.append(scopeDetails(token));
        list.append(item);
      }
      target.append(list);
      if (entry.rules.length) {
        const rules = document.createElement('details'); rules.className = 'ds-source-rules';
        const summary = document.createElement('summary'); summary.textContent = `Related source rules (${entry.rules.length})`;
        const guidance = document.createElement('p');
        guidance.textContent = 'These are related product rules, including shared styles and context-specific variants. A rule applies only when its selector and conditions match. Fixed structural values are shown as written; they are not invented tokens. Asset paths are relative to feed.css.';
        rules.append(summary, guidance);
        for (const index of entry.rules) {
          const rule = data.rules[index], article = document.createElement('div'); article.className = 'ds-source-rule';
          const pre = document.createElement('pre'), code = document.createElement('code'); code.textContent = rule.css; pre.append(code);
          article.append(pre, button('Copy rule', 'copyText', rule.css, `Copy source rule ${rule.selector}`)); rules.append(article);
        }
        target.append(rules);
      }
      details.dataset.ready = 'true';
    } catch (error) {
      delete details.dataset.ready;
      target.replaceChildren(); const note = document.createElement('p');
      note.textContent = `${error.message}. Close and reopen this section to retry, or use All tokens.`; target.append(note);
    }
  }

  function init(data) {
    tokenMap = new Map(data.tokens.map(token => [token.name, token]));
    document.querySelector('[data-copy-all-tokens]').disabled = false;
    enhanceNames();
    for (const details of document.querySelectorAll('.ds-token-spec')) {
      details.addEventListener('toggle', () => renderSpec(details));
      if (details.open) renderSpec(details);
    }
  }

  function fallback(text) {
    let dialog = document.getElementById('ds-copy-fallback');
    if (!dialog) {
      dialog = document.createElement('dialog'); dialog.id = 'ds-copy-fallback'; dialog.className = 'ds-copy-fallback';
      dialog.setAttribute('aria-labelledby', 'ds-copy-fallback-heading');
      const heading = document.createElement('h2'); heading.id = 'ds-copy-fallback-heading'; heading.textContent = 'Copy this text';
      const note = document.createElement('p'); note.textContent = 'Clipboard access is unavailable. Press Cmd+C or Ctrl+C to copy the selected text.';
      const text = document.createElement('textarea'); text.readOnly = true; text.setAttribute('aria-label', 'Text to copy');
      const close = document.createElement('button'); close.type = 'button'; close.className = 'ds-theme-button'; close.textContent = 'Close'; close.addEventListener('click', () => dialog.close());
      dialog.append(heading, note, text, close); document.body.append(dialog);
    }
    const field = dialog.querySelector('textarea'); field.value = text;
    if (!dialog.open) dialog.showModal(); field.focus(); field.select();
  }

  return { init, nameControl, usage, searchText, fallback };
})();
