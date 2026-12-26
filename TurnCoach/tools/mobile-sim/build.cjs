// Build only the offline simulator and a deterministic four-word seeded driver.
// Read README.md here for the exact upstream commit and archive digest.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
if (!process.env.PS_ROOT) throw Error('Set PS_ROOT as described in tools/mobile-sim/README.md');
const root = path.resolve(process.env.PS_ROOT);
const app = path.resolve(__dirname, '../..');
const esbuild = require(require.resolve('esbuild', { paths: [root] }));
if (esbuild.version !== '0.25.12') throw Error('Expected esbuild 0.25.12');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const format = read('config/formats.ts').match(
  /\t\{\n\t\tname: "\[Gen 9 Champions\] BSS Reg M-D",[\s\S]*?\n\t\},/,
)[0];
const tables = [];
for (const base of ['data/', 'data/mods/champions/']) {
  for (const table of [
    'abilities',
    'rulesets',
    'formats-data',
    'items',
    'moves',
    'natures',
    'pokedex',
    'scripts',
    'conditions',
    'typechart',
  ]) {
    const id = base + table;
    if (fs.existsSync(path.join(root, id + '.ts')))
      tables.push(`case '${id}':dataObject=require('../${id}');break;`);
  }
}
function patch(file) {
  let source = fs.readFileSync(file, 'utf8');
  function replace(pattern, value) {
    const next = source.replace(pattern, value);
    if (next === source) throw Error(file + ' missing anchor ' + String(pattern));
    source = next;
  }
  switch (path.basename(file)) {
    case 'dex.ts':
      replace(/import \* as fs .*\nimport \* as path .*\n/, '');
      replace(/const DATA_DIR = .*\nconst MODS_DIR = .*\n/, "const DATA_DIR='data', MODS_DIR='data/mods';\n");
      replace('fs.readdirSync(MODS_DIR)', "['champions']");
      replace("require(path.resolve(DATA_DIR, 'aliases'))", "require('../data/aliases')");
      replace(
        'const dataObject = require(filePath);',
        'let dataObject; switch(filePath){' + tables.join('') + 'default:return undefined;}',
      );
      replace("'Learnsets', ", '');
      replace(", 'PokemonGoData',", ',');
      break;
    case 'dex-species.ts':
      // Merging identical objects with their parent is an optional memory optimization.
      replace("import { isDeepStrictEqual } from 'node:util';", 'const isDeepStrictEqual = Object.is;');
      break;
    case 'dex-text.ts':
      replace(/import \* as path .*\n/, '');
      replace(/const TEXT_DIR = .*\n/, '');
      replace(/const filePath = [\s\S]*?return require\(filePath\)\[exportName\];/, 'return {};');
      break;
    case 'dex-formats.ts':
      replace(/\/\/ Load formats[\s\S]*?let section = '';/, 'let Formats=[' + format + "];let section='';");
      break;
    case 'teams.ts':
      replace(
        /let TeamGenerator;[\s\S]*?return new TeamGenerator\(format, seed\);/,
        "throw Error('Explicit teams only');",
      );
      break;
    case 'prng.ts':
      replace(/import \{ Chacha20 \} .*\n/, '');
      replace(/this\.rng = new SodiumRNG\(.*;/, "throw Error('Four-word seeds only');");
      replace('PRNG.convertSeed(SodiumRNG.generateSeed())', 'PRNG.convertSeed(Gen5RNG.generateSeed())');
      replace(/export class SodiumRNG[\s\S]*?export class Gen5RNG/, 'export class Gen5RNG');
      break;
  }
  return { loader: 'ts', contents: source };
}
// Reuse the CLI's seeded previews, set conversion and scoped observations. Only
// the cache size and visible identity under Illusion/Transform differ on device.
// play-local.js supplies the explicit item, suppression and replacement
// adapter, so disable the CLI-only itemRules branch in the inlined driver.
function inputs() {
  const script = fs.readFileSync(path.join(app, 'selfplay/sim.cjs'), 'utf8');
  const source = script.slice(
    script.indexOf('const B = BattleEngine,'),
    script.indexOf('const scoresCache ='),
  );
  const identity = 'const s = species.get(p.species.id) || species.get(toID(p.set.species));';
  if (!source.includes(identity) || !source.includes('cache.size > 35000'))
    throw Error('Inspect selfplay/sim.cjs adapter after upstream changes');
  return {
    loader: 'js',
    resolveDir: root,
    contents:
      "import {toID} from './sim/dex'; const exact=false, tracked=true;\n" +
      source
        .replace('B.setData(data);', '')
        .replace(/if\s*\(itemRules\)\s*require\(['"]\.\.\/web\/replacement\.js['"]\);/, '')
        .replace(/\s*\.\.\.\(itemRules\s*\?\s*\{[^}]*\}\s*:\s*\{\}\s*\),/, '')
        .replace('p.ability,', 'p.ability, p.abilityState, p.abilityOn, p.fireBoost,')
        .replace('cache.size > 35000', 'cache.size >= 1024')
        .replace(
          identity,
          `
          const apparent = !own && p.illusion ? p.illusion : p;
          const s = (!own && p.transformed ? null : species.get(apparent.species.id))
            || species.get(toID(apparent.set.species));
        `,
        ) +
      'export {random,preview,toSet,observation,mon};',
  };
}

async function build() {
  const out = path.join(app, 'web');
  const result = await esbuild.build({
    stdin: {
      contents:
        "export {Battle} from './sim/battle'; export {Dex,toID} from './sim/dex'; export {default as teams} from 'tc-presets'; export * from 'tc-inputs';",
      resolveDir: root,
      loader: 'ts',
    },
    write: false,
    bundle: true,
    platform: 'browser',
    format: 'iife',
    globalName: 'LocalPS',
    target: 'es2020',
    charset: 'utf8',
    minify: true,
    banner: {
      js:
        '/*! Pokémon Showdown 482fd0b15b7cbb740e3f9dc35c26d29bf9b613a9 · TurnCoach offline calculations\n' +
        read('LICENSE') +
        '\n*/',
    },
    plugins: [
      {
        name: 'offline-sim',
        setup(builder) {
          builder.onResolve({ filter: /^tc-presets$/ }, () => ({
            path: path.join(app, 'selfplay/teams.json'),
          }));
          builder.onResolve({ filter: /^tc-inputs$/ }, () => ({
            path: 'tc-inputs',
            namespace: 'virtual',
          }));
          builder.onLoad({ filter: /^tc-inputs$/, namespace: 'virtual' }, inputs);
          builder.onLoad({ filter: /[\\/]sim[\\/][^\\/]+\.ts$/ }, (args) => patch(args.path));
        },
      },
    ],
  });
  const js = result.outputFiles[0].text;
  if (/itemRules|Dynamic require|\brequire\(|\bfetch\(|\beval\(|__dirname/.test(js))
    throw Error('Unexpected dynamic dependency');
  fs.writeFileSync(path.join(out, 'sim-runtime.js'), js);
  console.log('M-D worker engine', Buffer.byteLength(js), 'bytes');
}
build().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
