"""Light-mode guidance shared with the downloadable document builder."""
import html
import json
from pathlib import Path

DATA_PATH = Path(__file__).parent / 'data' / 'light-mode-guide.json'
PALETTE_TOKENS = ['--color-background-surface', '--answers-page-bg', '--color-text-primary', '--color-text-body', '--auth-link', '--color-background-callout', '--color-accent-foreground', '--buttons-primary-label-on-dark', '--color-border-default', '--color-icon-default']


def build_light_mode_reference():
    guide = json.loads(DATA_PATH.read_text())
    escape = html.escape
    parts = [f'''<section id="light-mode" class="ds-section ds-light-mode" aria-labelledby="light-mode-title">
      <div class="ds-section-heading"><p class="ds-eyebrow">Cross-team reference · Version {guide['version']} · {guide['updated']}</p>
      <h2 id="light-mode-title">Light mode design guide</h2><p>{escape(guide['intro'])}</p></div>
      <p>{escape(guide['scope'])}</p>
      <div class="ds-hero-actions"><a class="button-primary" href="downloads/trend-hunter-light-mode-guide.pdf" download>Download PDF guide</a><a class="ds-text-link" href="downloads/trend-hunter-light-mode-guide.docx" download>Download editable Word guide</a></div>
      <p class="ds-note">Share this tab with Marketing, Product and Design. The examples below keep their light appearance while the rest of this reference follows the theme switch.</p>
      <div class="ds-light-examples" aria-label="Light-mode component examples">
        <figure class="ds-light-example"><div class="ds-light-preview"><img src="../assets/feed/wordmark-light.svg?v=4" width="160" height="40" alt="Trend Hunter light wordmark"><span class="ds-light-cta">EXPLORE THE STORIES</span></div><figcaption>Near-black button · Lime label</figcaption></figure>
        <figure class="ds-light-example"><div class="ds-light-preview"><span class="ds-light-choice">A USEFUL GADGET</span><a class="ds-light-link" href="../onboarding.html#about-you">Explore the stories</a></div><figcaption>Purple selection · Darker purple link</figcaption></figure>
        <figure class="ds-light-example"><div class="ds-light-preview"><div class="ds-light-progress"><span class="ds-light-complete" aria-label="Completed step"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></span><span class="ds-light-connector"></span><span class="ds-light-current" aria-label="Current step 2">2</span></div><span class="ds-light-progress-label">About you</span></div><figcaption>Green progress · White completed check</figcaption></figure>
      </div>''']
    for page_index, page in enumerate(guide['pages'], 1):
        parts.append(f'<article class="ds-light-chapter" aria-labelledby="light-mode-chapter-{page_index}"><h3 id="light-mode-chapter-{page_index}">{page_index:02d} · {escape(page["title"])}</h3>')
        for section in page['sections']:
            parts.append(f'<h4>{escape(section["title"])}</h4>')
            for block in section['blocks']:
                kind = block['type']
                if kind == 'paragraph':
                    parts.append(f'<p>{escape(block["text"])}</p>')
                elif kind in ('bullets', 'numbered'):
                    tag = 'ol' if kind == 'numbered' else 'ul'
                    parts.append(f'<{tag}>' + ''.join(f'<li>{escape(item)}</li>' for item in block['items']) + f'</{tag}>')
                elif kind == 'table':
                    if block.get('kind') == 'palette':
                        parts.append('<div class="ds-light-palette">')
                        for index, (role, color, usage) in enumerate(block['rows']):
                            token = PALETTE_TOKENS[index]
                            parts.append(f'<div class="ds-light-color"><span class="ds-light-color-chip" style="--sample-color:{color}" aria-hidden="true"></span><div><strong>{escape(role)}</strong><code>{color}</code><p>{escape(usage)}</p><code>{token}</code><button class="ds-copy" type="button" data-copy="{token}">Copy CSS</button></div><button class="ds-copy" type="button" data-copy-value="{color}" aria-label="Copy {escape(role)} {color}">Copy hex</button></div>')
                        parts.append('</div>')
                    else:
                        label = escape(section['title'])
                        parts.append(f'<div class="ds-light-table-scroll" tabindex="0" role="region" aria-label="{label} table"><table><thead><tr>' + ''.join(f'<th scope="col">{escape(h)}</th>' for h in block['headers']) + '</tr></thead><tbody>')
                        for row in block['rows']:
                            parts.append('<tr>' + ''.join(f'<th scope="row">{escape(cell)}</th>' if index == 0 else f'<td>{escape(cell)}</td>' for index, cell in enumerate(row)) + '</tr>')
                        parts.append('</tbody></table></div>')
                elif kind == 'sources':
                    parts.append('<ol class="ds-light-sources">' + ''.join(f'<li id="light-mode-source-{source["id"]}"><a href="{escape(source["url"])}">{escape(source["label"])}</a></li>' for source in guide['sources']) + '</ol>')
        parts.append('</article>')
    parts.append('</section>')
    return '\n'.join(parts)
