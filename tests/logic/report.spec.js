const { test, expect } = require('../support/venice');
const { errorReport, readBlock } = require('../support/script');

const numbered = (count) => Array.from({ length: count }, (_, i) => `line ${i + 1};`).join('\n');
const report = (code, ...errors) => errorReport({ title: 'Game', lang: 'js', code }, errors);

test('names the code, the error and the lines around it', () => {
  expect(report(numbered(30), 'Uncaught TypeError: x is null\n    at start, line 11\n    at line 20')).toBe([
    'I ran your code "Game" (js, 30 lines) and got this error:',
    '```\nUncaught TypeError: x is null\n    at start, line 11\n    at line 20\n```',
    'It points at line 11:',
    '```\n   8 | line 8;\n   9 | line 9;\n  10 | line 10;\n> 11 | line 11;\n  12 | line 12;\n  13 | line 13;\n```',
    'Please fix it and send me the complete code again.',
  ].join('\n\n'));
});

test('says that a syntax mistake can be earlier', () => {
  expect(report(numbered(30), 'Syntax error: Unexpected token (19:3)')).toContain('It points at line 19, but the mistake can be just before it:');
  expect(report(numbered(30), "Uncaught SyntaxError: Unexpected token ';'\n    at line 2")).toContain('It points at line 2, but the mistake can be just before it:');
});

test('works at the edges, and without a line', () => {
  expect(report(numbered(3), 'Error: a\n    at line 1')).toContain('```\n> 1 | line 1;\n  2 | line 2;\n  3 | line 3;\n```');
  expect(report(numbered(3), 'Error: a\n    at line 3')).toContain('  2 | line 2;\n> 3 | line 3;\n```');
  for (const error of ['A script from another site failed. The browser hides the details.', 'Error: a\n    at line 99']) {
    expect(report(numbered(3), error)).toBe(`I ran your code "Game" (js, 3 lines) and got this error:\n\n\`\`\`\n${error}\n\`\`\`\n\nPlease fix it and send me the complete code again.`);
  }
});

test('prefers what stopped the code over what it logged on the way', () => {
  const text = report(numbered(9), 'score is negative', 'Uncaught Error: boom\n    at line 5');
  expect(text).toContain('Uncaught Error: boom');
  expect(text).not.toContain('score is negative');
  expect(report(numbered(9), 'score is negative', 'another note')).toContain('score is negative');
});

// Pasted into the chat, the message is on the page like any other code.
test('is not taken for code itself', () => {
  const files = [{ name: 'game.js', code: "const box = document.querySelector('#box');\nbox.addEventListener('click', () => {\n  box.textContent = 'Hit';\n});\nconst list = [1, 2, 3];" }];
  for (const error of [
    'TypeError: document.querySelector(...) is null\n    at line 1 of game.js',
    'TypeError: can\'t access property "addEventListener", box is null\n    at line 2 of game.js',
    'Uncaught TypeError: Cannot read properties of null (reading \'addEventListener\')\n    at line 2 of game.js',
    'Syntax error in game.js: Unexpected token (5:20)\n\n  4 | });\n> 5 | const list = [1, 2, 3];\n    |                    ^',
    'InvalidStateError [code-11]: the box is gone\n    at line 3 of game.js',
  ]) {
    const text = errorReport({ title: 'Box', lang: 'project', code: '', files }, [error]);
    const quoted = [...text.matchAll(/([^\n]*)\n\n?```\n([^]*?)\n```/g)];
    expect(quoted).toHaveLength(2);
    for (const [, above, code] of quoted) expect(readBlock('', code, [above]), code).toMatchObject({ lang: 'text', kind: null, whole: false, file: null });
  }
});

test.describe('for a project', () => {
  const files = [{ name: 'index.html', code: numbered(8) }, { name: 'src/game.js', code: numbered(30) }, { name: 'script.js', note: 'part 2', code: numbered(5) }];
  const about = (...errors) => errorReport({ title: 'Snake', lang: 'project', code: 'all of it', files }, errors);

  test('names the file, shows its lines and asks for whole files', () => {
    expect(about('Uncaught TypeError: x is null\n    at move, line 11 of src/game.js\n    at line 4 of index.html')).toBe([
      'I ran your project "Snake" (index.html, src/game.js, script.js (part 2)) and got this error:',
      '```\nUncaught TypeError: x is null\n    at move, line 11 of src/game.js\n    at line 4 of index.html\n```',
      'It points at line 11 of src/game.js:',
      '```\n   8 | line 8;\n   9 | line 9;\n  10 | line 10;\n> 11 | line 11;\n  12 | line 12;\n  13 | line 13;\n```',
      'Please fix it. Send me every file you change again, complete and with its file name above the code.',
    ].join('\n\n'));
  });

  test('finds the file in other kinds of messages', () => {
    expect(about('Syntax error in src/game.js: Unexpected token (19:3)')).toContain('It points at line 19 of src/game.js, but the mistake can be just before it:');
    expect(about('Error: a\n    at line 2 of script.js (part 2)')).toContain('It points at line 2 of script.js (part 2):');
    expect(about('A script from another site failed. The browser hides the details.')).not.toContain('It points at');
    expect(about('Error: a\n    at line 2')).not.toContain('It points at');
  });
});
