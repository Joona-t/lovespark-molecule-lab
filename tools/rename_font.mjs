// Rename a WOFF2 font: its family, full, unique and PostScript names (name IDs 1, 3, 4, 6 and 16) are replaced, and
// nothing else in the file changes (every other table keeps its bytes; the WOFF2 stream is recompressed with brotli).
// Why: the Open Font License forbids a modified font, a subset included, from using a Reserved Font Name. The subsets of
// Lexend and Black Han Sans that Molecule Lab ships are renamed so they claim no reserved name (fonts/SOURCES.md).
//
//   node tools/rename_font.mjs IN.woff2 OUT.woff2 "Family Name" PostScriptName
//   node tools/rename_font.mjs --names FILE.woff2        # print the name table, the glyph count and the sha256
//
// Uses only node's own zlib (brotli). Run once per font; the output is committed, this script says how it was made.
import { readFileSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync, brotliCompressSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';

const TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

function readB128(buf, o) { let v = 0; for (let i = 0; i < 5; i++) { const b = buf[o.p++]; v = (v * 128) + (b & 0x7f); if (!(b & 0x80)) return v; } throw new Error('bad UIntBase128'); }
function writeB128(v) { const out = [v & 0x7f]; v = Math.floor(v / 128); while (v > 0) { out.unshift((v & 0x7f) | 0x80); v = Math.floor(v / 128); } return out; }

/** The WOFF2 file as { header fields, tables: [{ flags, tag, orig, len, transformed, data }] }. */
function readWoff2(buf) {
  if (buf.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  const flavor = buf.readUInt32BE(4), numTables = buf.readUInt16BE(12), compLen = buf.readUInt32BE(20);
  const major = buf.readUInt16BE(24), minor = buf.readUInt16BE(26), metaOffset = buf.readUInt32BE(28), privOffset = buf.readUInt32BE(40);
  if (metaOffset || privOffset) throw new Error('WOFF2 metadata or private data blocks are not handled');
  if (flavor === 0x74746366) throw new Error('font collections are not handled');
  const o = { p: 48 }, tables = [];
  for (let i = 0; i < numTables; i++) {
    const flags = buf[o.p++];
    let tag = TAGS[flags & 0x3f];
    if ((flags & 0x3f) === 63) { tag = buf.toString('latin1', o.p, o.p + 4); o.p += 4; }
    const xf = (flags >> 6) & 3, orig = readB128(buf, o);
    const transformed = (tag === 'glyf' || tag === 'loca') ? xf === 0 : xf !== 0;
    const len = transformed ? readB128(buf, o) : orig;
    tables.push({ flags, tag, orig, len, transformed });
  }
  const data = brotliDecompressSync(buf.subarray(o.p, o.p + compLen));
  let off = 0;
  for (const t of tables) { t.data = data.subarray(off, off + t.len); off += t.len; }
  return { flavor, major, minor, tables };
}

function writeWoff2(f) {
  const dir = [];
  for (const t of f.tables) {
    dir.push(t.flags);
    if ((t.flags & 0x3f) === 63) dir.push(...Buffer.from(t.tag, 'latin1'));
    dir.push(...writeB128(t.orig));
    if (t.transformed) dir.push(...writeB128(t.len));
  }
  const stream = Buffer.concat(f.tables.map(t => t.data));
  const comp = brotliCompressSync(stream, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT, [constants.BROTLI_PARAM_SIZE_HINT]: stream.length } });
  const pad4 = n => (n + 3) & ~3;
  const totalSfnt = 12 + 16 * f.tables.length + f.tables.reduce((s, t) => s + pad4(t.orig), 0);
  const head = Buffer.alloc(48);
  head.write('wOF2', 0, 'latin1'); head.writeUInt32BE(f.flavor, 4);
  const length = pad4(48 + dir.length + comp.length);
  head.writeUInt32BE(length, 8); head.writeUInt16BE(f.tables.length, 12); head.writeUInt16BE(0, 14);
  head.writeUInt32BE(totalSfnt, 16); head.writeUInt32BE(comp.length, 20); head.writeUInt16BE(f.major, 24); head.writeUInt16BE(f.minor, 26);
  const out = Buffer.concat([head, Buffer.from(dir), comp]);
  return Buffer.concat([out, Buffer.alloc(length - out.length)]);
}

/** name table records: [{ plat, enc, lang, id, text }] */
function readName(t) {
  const count = t.readUInt16BE(2), so = t.readUInt16BE(4), recs = [];
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12, plat = t.readUInt16BE(r), enc = t.readUInt16BE(r + 2), lang = t.readUInt16BE(r + 4), id = t.readUInt16BE(r + 6), len = t.readUInt16BE(r + 8), at = so + t.readUInt16BE(r + 10);
    const raw = Buffer.from(t.subarray(at, at + len));
    recs.push({ plat, enc, lang, id, text: plat === 3 || plat === 0 ? raw.swap16().toString('utf16le') : raw.toString('latin1') });
  }
  return recs;
}
function writeName(recs) {
  recs = [...recs].sort((a, b) => a.plat - b.plat || a.enc - b.enc || a.lang - b.lang || a.id - b.id);
  const strings = recs.map(r => (r.plat === 3 || r.plat === 0 ? Buffer.from(r.text, 'utf16le').swap16() : Buffer.from(r.text, 'latin1')));
  const so = 6 + 12 * recs.length, head = Buffer.alloc(so);
  head.writeUInt16BE(0, 0); head.writeUInt16BE(recs.length, 2); head.writeUInt16BE(so, 4);
  let off = 0;
  recs.forEach((r, i) => {
    const p = 6 + i * 12;
    head.writeUInt16BE(r.plat, p); head.writeUInt16BE(r.enc, p + 2); head.writeUInt16BE(r.lang, p + 4); head.writeUInt16BE(r.id, p + 6);
    head.writeUInt16BE(strings[i].length, p + 8); head.writeUInt16BE(off, p + 10); off += strings[i].length;
  });
  return Buffer.concat([head, ...strings]);
}

const args = process.argv.slice(2);
if (args[0] === '--names') {
  const buf = readFileSync(args[1]), f = readWoff2(buf), name = f.tables.find(t => t.tag === 'name');
  const ids = {};
  for (const r of readName(name.data)) if (!(r.id in ids) || r.plat === 3) ids[r.id] = r.text;
  console.log(JSON.stringify({ sha256: createHash('sha256').update(buf).digest('hex'), bytes: buf.length, glyphs: f.tables.find(t => t.tag === 'maxp').data.readUInt16BE(4), names: ids }, null, 1));
} else {
  const [inPath, outPath, family, ps] = args;
  if (!family || !ps || !/^[A-Za-z0-9-]{1,63}$/.test(ps)) throw new Error('usage: rename_font.mjs IN.woff2 OUT.woff2 "Family Name" PostScriptName');
  const f = readWoff2(readFileSync(inPath)), name = f.tables.find(t => t.tag === 'name');
  if (name.transformed) throw new Error('a transformed name table is not handled');
  const recs = readName(name.data), sub = recs.find(r => r.id === 2 && r.plat === 3)?.text || 'Regular';
  const version = (recs.find(r => r.id === 5 && r.plat === 3)?.text || '').replace(/;.*/, '');
  const now = { 1: family, 3: `${version};${ps}`, 4: sub === 'Regular' ? family : `${family} ${sub}`, 6: `${ps}-${sub.replace(/\s+/g, '')}`, 16: family };
  // the named instances of a variable font carry PostScript names of their own ("Lexend-Bold"): renamed the same way
  const oldPs = (recs.find(r => r.id === 6 && r.plat === 3)?.text || '').split('-')[0];
  const out = recs.map(r => (r.id in now ? { ...r, text: now[r.id] } : r.id >= 256 && oldPs && r.text.startsWith(`${oldPs}-`) ? { ...r, text: ps + r.text.slice(oldPs.length) } : r));
  for (const id of [1, 3, 4, 6]) if (!out.some(r => r.id === id && r.plat === 3)) out.push({ plat: 3, enc: 1, lang: 0x409, id, text: now[id] });
  name.data = writeName(out); name.orig = name.len = name.data.length;
  const bytes = writeWoff2(f);
  writeFileSync(outPath, bytes);
  console.log(`${outPath}: ${bytes.length} bytes, sha256 ${createHash('sha256').update(bytes).digest('hex')}, family ${JSON.stringify(family)}`);
}
