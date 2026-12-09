import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSvgText, isSvgDataUrl, svgTextOfDataUrl, SVG_MAX_BYTES } from '../src/core/svg-clean.js';
import { createHelpStore } from '../src/integration/help-store.js';
import { isImageCover } from '../src/core/help-edits.js';

const dataUrl = text => `data:image/svg+xml;base64,${Buffer.from(text, 'utf8').toString('base64')}`;

test('an svg is read from a data: URL (base64 or percent-encoded, Cyrillic stays)', () => {
  assert.equal(isSvgDataUrl('data:image/svg+xml;base64,AAAA'), true);
  assert.equal(isSvgDataUrl('data:image/png;base64,AAAA'), false);
  assert.equal(svgTextOfDataUrl(dataUrl('<svg><title>Книга</title></svg>')), '<svg><title>Книга</title></svg>');
  assert.equal(svgTextOfDataUrl('data:image/svg+xml;utf8,%3Csvg%3E%3C%2Fsvg%3E'), '<svg></svg>');
  assert.throws(() => svgTextOfDataUrl('data:image/png;base64,AAAA'), /не SVG/);
});

test('everything in an svg that can run is cut out, the picture stays', () => {
  const dirty = `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" viewBox="0 0 10 10">
    <script>alert(1)</script><script src="x.js"/>
    <rect width="5" height="5" fill="red" onclick='steal()' style="fill:url(http://evil.example/a.png)"/>
    <a href="javascript:alert(1)"><circle r="2"/></a>
    <a xlink:href="https://evil.example"><circle r="3"/></a>
    <foreignObject><div>x</div></foreignObject>
    <image href="data:image/png;base64,AAAA"/>
    <use href="#part"/><path fill="url(#grad)" d="M0 0"/><style>@import url(http://evil.example/a.css); .a{fill:url('#grad')}</style>
  </svg>`;
  const clean = cleanSvgText(dirty);
  assert.doesNotMatch(clean, /<script|onload|onclick|javascript:|evil\.example|foreignObject|DOCTYPE|ENTITY|@import/i);
  assert.match(clean, /<rect width="5"/);
  assert.match(clean, /<circle r="2"\/>/);
  assert.match(clean, /href="data:image\/png/, 'a picture inside the file stays');
  assert.match(clean, /href="#part"/, 'a link to a part of the same file stays');
  assert.match(clean, /url\(#grad\)/);
  assert.match(clean, /url\('#grad'\)/);
});

test('a file that is not an svg, or is too big, is refused in plain words', () => {
  assert.throws(() => cleanSvgText('<html></html>'), /нет SVG/);
  assert.throws(() => cleanSvgText(`<svg>${'a'.repeat(SVG_MAX_BYTES)}</svg>`), /слишком много/);
});

test('the store puts an svg among the user files cleaned, takes it off by its path, and sends other pictures the old way', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => { calls.push([url, options.body ? JSON.parse(options.body) : null]); return { ok: true, status: 200 }; };
  const sentOther = [];
  const dropped = [];
  const store = createHelpStore({
    context: { getRequestHeaders: () => ({}) }, fetchImpl,
    upload: async url => { sentOther.push(url); return 'user/images/x.png'; },
    drop: async path => { dropped.push(path); },
  });
  const path = await store.uploadImage(dataUrl('<svg onload="x()"><rect/></svg>'));
  assert.match(path, /^user\/files\/helpsvg[\w-]*\.svg$/);
  assert.equal(isImageCover(path), true, 'an svg path is a picture for a cover');
  const [url, body] = calls.at(-1);
  assert.equal(url, '/api/files/upload');
  assert.equal(body.name, path.slice('user/files/'.length));
  assert.equal(Buffer.from(body.data, 'base64').toString('utf8'), '<svg><rect/></svg>', 'the stored text is the cleaned one');
  assert.equal(await store.uploadImage('data:image/png;base64,AAAA'), 'user/images/x.png');
  assert.equal(sentOther.length, 1, 'only the png went the old way');
  store.dropImage(path);
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(calls.at(-1), ['/api/files/delete', { path }]);
  assert.deepEqual(dropped, [], 'an svg is not deleted as an image of the images folder');
  store.dropImage('user/images/x.png');
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(dropped, ['user/images/x.png']);
});
