// Previews get a small check in every loop and function, so that stuck code can be stopped.
// This adds the checks to thousands of real files and has a real JavaScript parser compare the
// result with the original: apart from the checks, nothing may be different.
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const { test, expect, ROOT } = require('../support/venice');
const { addBrakes } = require('../support/script');

const LOOPS = /^(?:While|DoWhile|For|ForOf|ForIn)Statement$/;
const isCheck = (node) => Boolean(node) && node.type === 'LogicalExpression' && node.right.type === 'CallExpression' && node.right.callee.name === '__vcsBrake';

function parse(code) {
  for (const sourceType of ['module', 'script']) {
    try {
      return acorn.parse(code, { ecmaVersion: 'latest', sourceType, locations: true, allowReturnOutsideFunction: true, allowHashBang: true, allowAwaitOutsideFunction: sourceType === 'module' });
    } catch { /* not this kind, or not JavaScript at all */ }
  }
  return null;
}

// The syntax tree as plain text, with line numbers but without our checks.
function outline(tree) {
  let loops = 0;
  let checkedLoops = 0;

  function plain(node) {
    if (Array.isArray(node)) return node.map(plain);
    if (typeof node === 'bigint' || node instanceof RegExp) return String(node);
    if (node === null || typeof node !== 'object') return node;
    if (LOOPS.test(node.type)) loops += 1;
    if (node.type === 'SequenceExpression' && isCheck(node.expressions[0])) {
      checkedLoops += 1;
      const rest = node.expressions.slice(1);
      return plain(rest.length === 1 ? rest[0] : { ...node, expressions: rest, loc: rest[0].loc });
    }
    const result = { line: node.loc && node.loc.start.line };
    for (const [key, value] of Object.entries(node)) {
      if (['start', 'end', 'loc', 'raw'].includes(key)) continue;
      const isBody = key === 'body' && Array.isArray(value) && value[0] && value[0].type === 'ExpressionStatement' && isCheck(value[0].expression);
      result[key] = plain(isBody ? value.slice(1) : value);
    }
    // for (;;) becomes for (; check, true;), which means the same.
    if (node.type === 'ForStatement' && result.test && result.test.type === 'Literal' && result.test.value === true) result.test = null;
    return result;
  }

  const text = JSON.stringify(plain(tree));
  return { text, loops, checkedLoops };
}

function filesIn(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) return filesIn(file);
    return /\.[cm]?js$/.test(entry.name) && fs.statSync(file).size < 1.5e6 ? [file] : [];
  });
}

const modules = path.join(ROOT, 'node_modules');
const packages = fs.existsSync(modules) ? fs.readdirSync(modules).filter((name) => !name.startsWith('.')) : [];
const named = ['three', 'lodash', 'test262-parser-tests'];
const groups = [...named.map((name) => [name, [name]]), ['all other packages', packages.filter((name) => !named.includes(name))]];

test.describe('checks for stuck code change nothing else', () => {
  test.setTimeout(180000);

  for (const [name, folders] of groups) {
    test(name, () => {
      let files = 0;
      let loops = 0;
      for (const file of folders.flatMap((folder) => filesIn(path.join(modules, folder)))) {
        const code = fs.readFileSync(file, 'utf8');
        const tree = parse(code);
        if (!tree) continue;
        const where = path.relative(modules, file);
        const checked = addBrakes(code);
        const before = outline(tree);
        if (checked === code) {
          // Code that starts workers is left alone on purpose.
          if (!/\bWorker\b/.test(code)) expect(before.loops, `${where} has loops, but got no checks`).toBe(0);
          continue;
        }
        const after = parse(checked);
        expect(after, `${where} can't be read any more`).not.toBeNull();
        const outlined = outline(after);
        expect(outlined.text === before.text, `${where} means something else now`).toBe(true);
        expect(outlined.checkedLoops, `${where}: loops with a check`).toBe(before.loops);
        files += 1;
        loops += before.loops;
      }
      expect(files).toBeGreaterThan(100);
      console.log(`${name}: ${files} files, ${loops} loops`);
    });
  }
});

test('broken code is left exactly as it is', () => {
  for (const code of ['while (x < 5 { x++; }', 'function f() { if (a) { return 1; }', 'for (let i = 0; i < 3; i++) }']) expect(addBrakes(code)).toBe(code);
});
