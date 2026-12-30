/** Expand the Slovenian Hunspell dictionary once into a sorted, front-coded and compressed word list.
 *  Usage (from the project folder): node renderer/tabletop/tools/build-words.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { expandHunspellDictionaryAsync } from '../../games/word-tiles/hunspell-dictionary.js';
import { ALPHABET } from '../rules/words.js';

const from = name => readFileSync(new URL(`../../games/word-tiles/dictionary/${name}`, import.meta.url), 'utf8'), allowed = new RegExp(`^[${ALPHABET.join('')}]{2,15}$`);
const all = await expandHunspellDictionaryAsync(from('sl_SI.dic'), from('sl_SI.aff'), { minimumLength: 2, maximumLength: 15 });
const words = [...new Set([...all].map(w => w.toUpperCase()).filter(w => allowed.test(w)))].sort((a, b) => a < b ? -1 : 1);
let last = '', out = ''; for (const w of words) { let k = 0; while (k < last.length && last[k] === w[k]) k++; out += k.toString(16) + w.slice(k); last = w; }
const data = gzipSync(Buffer.from(out), { level: 9 }); writeFileSync(new URL('../data/words-sl.txt.gz', import.meta.url), data); console.log(`${words.length} words, ${(data.length / 1e6).toFixed(2)} MB`);
