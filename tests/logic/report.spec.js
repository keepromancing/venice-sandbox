const { test, expect } = require('../support/venice');
const { errorReport } = require('../support/script');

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
