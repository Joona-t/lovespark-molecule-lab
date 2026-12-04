// Accessibility rules that can be read from the source without a browser (0.3.0, change-set C).
// The layout check (tools/check_layout.py) tests the same things on the rendered page, in every theme.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const css = readFileSync(new URL('styles.css', root), 'utf8');
const html = readFileSync(new URL('index.html', root), 'utf8');
const { elements } = JSON.parse(readFileSync(new URL('data/elements.json', root)));

test('categories: each of the 10 has its own colour and its own corner mark (B7, WCAG 1.4.1)', () => {
  const cats = [...new Set(elements.map(e => e.category))];
  assert.equal(cats.length, 10);
  const rule = cat => {
    const m = css.match(new RegExp(`\\[data-cat="${cat}"\\]\\s*\\{([^}]*)\\}`));
    assert.ok(m, `styles.css has no rule for ${cat}`);
    return m[1];
  };
  const prop = (body, name) => body.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();
  const colours = cats.map(c => prop(rule(c), '--cat')), cues = cats.map(c => prop(rule(c), '--cue'));
  cats.forEach((c, i) => { assert.ok(colours[i], `${c} has no --cat`); assert.ok(cues[i], `${c} has no --cue`); });
  assert.equal(new Set(colours).size, 10, `colours shared: ${colours}`);
  assert.equal(new Set(cues.map(c => c.replace(/\s+/g, ' '))).size, 10, `corner marks shared: ${cues.join(' | ')}`);
  assert.match(css, /\.el::after\s*\{[^}]*clip-path:\s*var\(--cue\)/);    // the mark is drawn on the cell, not only declared
});

test('forced colours and print each have their own block (B10, B22)', () => {
  assert.match(css, /@media \(forced-colors: active\)\s*\{/);
  assert.match(css, /@media print\s*\{/);
});

test('the page: one live region, a named picture, no inline script or style (CSP)', () => {
  assert.equal((html.match(/aria-live=/g) || []).length, 3);         // #live, #msg, the cell count
  assert.match(html, /<canvas id="view"[^>]*role="img"[^>]*aria-labelledby="view-name title"/);
  assert.doesNotMatch(html, /<script>(?!<\/script>)|<style|style="/);
  assert.match(html, /maxlength="400"/);
});
