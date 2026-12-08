"""Guard parsing of real CSS conditions and quoted values used by handoff."""
import unittest
from token_reference import css_rules, rule_css, split_css


class TokenReferenceTests(unittest.TestCase):
    def test_preserves_nested_conditions_and_theme_selector(self):
        source = '@media (width < 600px) { @supports (display: grid) { :root[data-theme="light"] .choice:hover { border-color: var(--color-border-focus); gap: var(--spacing-component-sm); } } }'
        rule, = list(css_rules(source))
        self.assertEqual(rule['conditions'], ['@media (width < 600px)', '@supports (display: grid)'])
        self.assertEqual(rule['selector'], ':root[data-theme="light"] .choice:hover')
        output = rule_css(rule)
        self.assertIn('border-color: var(--color-border-focus);', output)
        self.assertTrue(output.startswith('@media (width < 600px)'))

    def test_quoted_semicolons_braces_and_selector_commas_are_not_separators(self):
        source = '.icon:is(.one, .two), [data-icon="a,b"] { --mask: url("data:image/svg+xml;utf8,<svg>{x}</svg>"); content: "a;b"; color: var(--color-text-body); }'
        rules = list(css_rules(source))
        self.assertEqual(len(rules), 2)
        self.assertEqual(rules[0]['selector'], '.icon:is(.one, .two)')
        self.assertEqual(len(rules[0]['declarations']), 3)
        self.assertEqual(dict(rules[1]['declarations'])['content'], '"a;b"')

    def test_keyframe_frames_do_not_become_component_selectors(self):
        rules = list(css_rules('@keyframes enter { from { opacity: 0; } to { opacity: 1; } } .card { animation: enter var(--motion-hover); }'))
        self.assertEqual([rule['selector'] for rule in rules], ['.card'])

    def test_unclosed_source_fails_instead_of_silently_omitting_tokens(self):
        with self.assertRaisesRegex(ValueError, 'Unclosed CSS block'):
            list(css_rules('.card { color: var(--color-text-body);'))


if __name__ == '__main__': unittest.main()
