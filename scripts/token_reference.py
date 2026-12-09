"""Generate developer handoff from the product CSS, without a second style registry.

Related rules retain their selectors, states and media conditions. They are source
references, not a claim that every related selector matches a single specimen.
"""
import html
import json
import re
from collections import defaultdict
from html.parser import HTMLParser
from color_reference import resolve

TOKEN = re.compile(r'var\(\s*(--[\w-]+)')
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}


def split_css(text, separator):
    start = depth = 0
    quote = None
    escaped = False
    for i, char in enumerate(text):
        if escaped:
            escaped = False
            continue
        if char == '\\':
            escaped = True
            continue
        if quote:
            if char == quote: quote = None
        elif char in '\"\'': quote = char
        elif char in '([': depth += 1
        elif char in ')]': depth -= 1
        elif char == separator and depth == 0:
            yield text[start:i].strip()
            start = i + 1
    if text[start:].strip(): yield text[start:].strip()


def css_rules(source, conditions=()):
    """Read nested media/support rules, respecting strings and function values."""
    source = re.sub(r'/\*.*?\*/', '', source, flags=re.S)
    start = i = 0
    quote = None
    escaped = False
    while i < len(source):
        char = source[i]
        if escaped: escaped = False
        elif char == '\\': escaped = True
        elif quote:
            if char == quote: quote = None
        elif char in '\"\'': quote = char
        elif char == ';': start = i + 1
        elif char == '{':
            header = source[start:i].strip()
            body_start = i + 1
            depth = 1
            i += 1
            while i < len(source) and depth:
                char = source[i]
                if escaped: escaped = False
                elif char == '\\': escaped = True
                elif quote:
                    if char == quote: quote = None
                elif char in '\"\'': quote = char
                elif char == '{': depth += 1
                elif char == '}': depth -= 1
                i += 1
            if depth: raise ValueError('Unclosed CSS block: ' + header)
            body = source[body_start:i - 1]
            if header.startswith(('@media', '@supports', '@container', '@layer')):
                yield from css_rules(body, conditions + (header,))
            elif header and not header.startswith('@'):
                declarations = []
                for declaration in split_css(body, ';'):
                    if ':' not in declaration: continue
                    name, value = declaration.split(':', 1)
                    declarations.append((name.strip(), value.strip()))
                for selector in split_css(header, ','):
                    yield {'selector': selector, 'conditions': list(conditions), 'declarations': declarations}
            start = i
            continue
        i += 1


def rule_css(rule, declarations=None):
    body = '\n'.join(f'  {name}: {value};' for name, value in (declarations or rule['declarations']))
    text = f'{rule["selector"]} {{\n{body}\n}}'
    for condition in reversed(rule['conditions']):
        text = condition + ' {\n' + '\n'.join('  ' + line for line in text.splitlines()) + '\n}'
    return text


class ReferenceNodes(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.lines = [0]
        self.lines.extend(m.end() for m in re.finditer('\n', source))
        self.stack = []
        self.nodes = []

    def source_offset(self):
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        node = {'tag': tag, 'attrs': attrs, 'start': self.source_offset(), 'open_end': self.source_offset() + len(self.get_starttag_text())}
        if tag not in VOID: self.stack.append(node)

    def handle_startendtag(self, tag, attrs): pass

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, -1, -1):
            if self.stack[index]['tag'] != tag: continue
            node = self.stack[index]
            node['end'] = self.source_offset()
            self.nodes.append(node)
            del self.stack[index:]
            break


FOUNDATIONS = {
    'spacing': ('--spacing-',), 'shape': ('--radius-', '--stroke-', '--icon-size-'),
    'radius': ('--radius-', '--avatar-radius-'), 'borders': ('--stroke-', '--color-border-'),
    'icons': ('--icon-size-',), 'avatars': ('--avatar-',),
    'layout': ('--layout-', '--size-'), 'motion': ('--motion-',),
}
# These references describe topic children rendered by product JavaScript rather
# than embedding that interactive picker in the documentation specimen.
RUNTIME_CLASSES = {
    'onboarding-flow': {'page-onboarding', 'onboarding', 'topic-tile', 'topic-label', 'topic-icon', 'topic-grid', 'onboarding-suggestions-section', 'onboarding-suggestions-heading', 'onboarding-hunts', 'onboarding-articles'},
    'mobile-topic-picker': {'feed-topic-picker', 'topic-tile', 'topic-label', 'topic-icon', 'topic-grid'},
}


def enrich_token_reference(source, css, base, light, out, project):
    rules = list(css_rules(css))
    data = json.loads((out / 'tokens.json').read_text())
    tokens = {token['name']: token for token in data['tokens']}
    for token in tokens.values():
        token.update(kind='shared', scopes=[], usedBy=[], resolvedDark=resolve(token['name'], base), resolvedLight=resolve(token['name'], {**base, **light}))
    token_definitions = []
    for rule in rules:
        definitions = [(name, value) for name, value in rule['declarations'] if name.startswith('--')]
        if definitions: token_definitions.append(rule_css(rule, definitions))
        for name, value in definitions:
            if rule['selector'] in (':root', ':root[data-theme="light"]') and not rule['conditions']: continue
            if name not in tokens:
                tokens[name] = {'name': name, 'default': value, 'light': value, 'group': 'Component-scoped values', 'themeOverride': False, 'kind': 'scoped', 'scopes': [], 'usedBy': []}
            tokens[name]['scopes'].append({'selector': rule['selector'], 'conditions': rule['conditions'], 'value': value})
    runtime = defaultdict(set)
    for file in sorted(project.glob('*.js')):
        for name in re.findall(r"setProperty\(\s*['\"](--[\w-]+)['\"]", file.read_text()): runtime[name].add(file.name)
    references = set(TOKEN.findall(css))
    for name in sorted(references - tokens.keys()):
        tokens[name] = {'name': name, 'default': 'Set at runtime', 'light': 'Set at runtime', 'group': 'Runtime component parameters', 'themeOverride': False, 'kind': 'runtime', 'scopes': [], 'usedBy': [], 'runtimeSources': sorted(runtime.get(name, []))}
    for token in tokens.values(): token['selectors'] = []
    for rule in rules:
        direct_names = set(TOKEN.findall(';'.join(value for name, value in rule['declarations'])))
        for name in direct_names & tokens.keys():
            if rule['selector'] not in tokens[name]['selectors']: tokens[name]['selectors'].append(rule['selector'])

    def dependencies(names):
        result = set(names) & tokens.keys()
        pending = list(result)
        while pending:
            name = pending.pop()
            token = tokens[name]
            values = [token['default'], token['light'], *(scope['value'] for scope in token['scopes'])]
            for value in values:
                for dependency in TOKEN.findall(value):
                    if dependency in tokens and dependency not in result:
                        result.add(dependency); pending.append(dependency)
        return sorted(result)

    referenced_rules = []
    for rule in rules:
        if rule['selector'].startswith(':root') and not re.search(r'\.[a-zA-Z_-]', rule['selector']): continue
        design_declarations = [(name, value) for name, value in rule['declarations'] if TOKEN.search(value) or name.startswith('--') or name in ('text-transform', 'font-family', 'font-variation-settings', 'font-weight', 'font-size', 'line-height', 'letter-spacing')]
        if not design_declarations: continue
        referenced_rules.append({**rule, 'css': rule_css(rule), 'tokens': dependencies(TOKEN.findall(';'.join(value for name, value in rule['declarations'])) + [name for name, value in rule['declarations'] if name.startswith('--')])})
    reader = ReferenceNodes(source); reader.feed(source)
    entries = []
    inserts = []
    for node in sorted(reader.nodes, key=lambda node: node['start']):
        attrs = node['attrs']; classes = set(attrs.get('class', '').split())
        foundation = node['tag'] == 'section' and attrs.get('id') in FOUNDATIONS
        component = bool(classes & {'ds-component', 'ds-button-entry', 'ds-button-state-family', 'ds-avatar-size-card'})
        if not foundation and not component: continue
        snippet = source[node['open_end']:node['end']]
        heading = re.search(r'<(?:h[234]|strong)\b[^>]*>(.*?)</(?:h[234]|strong)>', snippet, re.S)
        label = html.unescape(re.sub('<[^>]+>', '', heading[1])).strip() if heading else attrs.get('id', 'Component')
        key = f'ds-handoff-{len(entries) + 1}'
        anchor = attrs.get('id') or key
        product_classes = set()
        for names in re.findall(r'\bclass=["\']([^"\']+)', snippet):
            product_classes.update(name for name in names.split() if not name.startswith('ds-'))
        product_classes.update(RUNTIME_CLASSES.get(attrs.get('id'), set()))
        matching = []
        for index, rule in enumerate(referenced_rules):
            selector_classes = set(re.findall(r'\.([a-zA-Z_-][\w-]*)', rule['selector']))
            if not selector_classes.intersection(product_classes): continue
            # Preserve complete selectors: parent/state constraints remain visible.
            matching.append(index)
        names = set(re.findall(r'--[\w-]+', snippet)) & tokens.keys()
        for index in matching: names.update(referenced_rules[index]['tokens'])
        if foundation:
            names.update(name for name in base if name.startswith(FOUNDATIONS[attrs['id']]))
        if component and not names:
            names.update({'--type-font-body', '--type-size-16', '--color-text-body'} & base.keys())
        names = dependencies(names)
        if not names: continue
        if 'id' not in attrs: inserts.append((node['open_end'] - 1, f' id="{key}"'))
        entry = {'id': key, 'anchor': anchor, 'label': label, 'tokens': names, 'rules': matching}
        entries.append(entry)
        for name in names:
            tokens[name]['usedBy'].append({'label': label, 'anchor': anchor})
        panel = f'<details class="ds-token-spec" data-token-spec="{key}"><summary>Developer tokens <span>{len(names)}</span></summary><div class="ds-token-spec-body"><p>Loading source tokens…</p></div></details>'
        inserts.append((node['end'], panel))
    for offset, content in sorted(inserts, reverse=True): source = source[:offset] + content + source[offset:]
    data['tokens'] = list(tokens.values())
    data['scopeNote'] = 'Shared tokens are available at :root. Component-scoped values and runtime parameters are listed with their context; do not treat them as global defaults.'
    (out / 'tokens.json').write_text(json.dumps(data, indent=2) + '\n')
    public_rules = [{key: value for key, value in rule.items() if key != 'declarations'} for rule in referenced_rules]
    (out / 'handoff.json').write_text(json.dumps({'source': '../feed.css', 'entries': entries, 'rules': public_rules}, separators=(',', ':')) + '\n')
    (out / 'tokens.css').write_text('/* Trend Hunter product tokens. Retain selectors and media conditions. */\n\n' + '\n\n'.join(token_definitions) + '\n')
    help_text = '''<aside class="ds-handoff-help" aria-labelledby="ds-handoff-title"><h2 id="ds-handoff-title">Brief your developer with tokens</h2><p>Click a token name to copy its exact name, such as <code>--type-topic-label</code>. <strong>Copy CSS</strong> copies its <code>var(...)</code> reference. <strong>Copy style</strong> copies a ready-to-paste CSS declaration. Open <strong>Developer tokens</strong> under a component for its token list and related source rules, including state, theme and viewport conditions.</p><p>For the topic-card text, ask for <code>--type-topic-label</code> with uppercase text. A class name such as <code>.topic-label</code> identifies a component; the token names identify its design values.</p><a class="ds-text-link" href="#tokens">Search every token and component</a> · <a class="ds-text-link" href="tokens.css" download>Download CSS tokens</a></aside>'''
    source = source.replace('<section id="spacing"', help_text + '\n<section id="spacing"', 1)
    source = source.replace('Search by name or value. The active value reflects the selected theme and this viewport.', 'Search by token name, value, component or selector. Shared tokens include dark and light values; component-scoped values and runtime parameters list their context. Click a token name to copy it, or Copy CSS for its var(...) reference.')
    source = source.replace('<details id="ds-inventory"', '<div class="ds-token-downloads"><button type="button" class="ds-copy" data-copy-all-tokens disabled>Copy all token names</button><a class="ds-text-link" href="tokens.css" download>Download CSS tokens</a><a class="ds-text-link" href="tokens.json" download>Download token JSON</a></div><details id="ds-inventory"')
    source = source.replace('named design tokens', 'shared design tokens')
    source = source.replace('<th scope="col"><span class="visually-hidden">Copy</span></th>', '')
    return source
