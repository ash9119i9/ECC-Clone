// Writes dictionary/custom.json from ztables.js: node areas/legacy/make-dictionary.js
import { readFileSync, writeFileSync } from 'node:fs';
import { customDictionary } from './ztables.js';
const at = n => new URL(`../../dictionary/${n}`, import.meta.url), read = n => JSON.parse(readFileSync(at(n)));
export const text = () => JSON.stringify(customDictionary({ ...read('more-tables.json'), ...read('tables.json') })).replace(/("\w+":\{"(?:text|table|type)")/g, '\n$1') + '\n';
if (process.argv[1] === new URL(import.meta.url).pathname) writeFileSync(at('custom.json'), text());
