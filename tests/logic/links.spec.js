const { test, expect } = require('../support/venice');
const { readBlock, readFiles, findProjects, projectTitle, buildDoc, answerWith, pack, unpack } = require('../support/script');
const { chats, chat, blocksOf } = require('../support/answers');
const { FIRST_LINK, FIRST_PROGRAM } = require('../snippets/links');

const read = (blocks) => blocks.map(({ label, code, above, ...rest }) => ({ ...readBlock(label, code, above), ...rest }));
const projectsIn = (blocks) => findProjects(readFiles(blocks)).map((project) => ({ ...project, kind: 'project', title: projectTitle(project) }));
// What the page finds in the text of a link: the newest project, or else the only block
function programIn(text) {
  const blocks = read(blocksOf([text]));
  return projectsIn(blocks).pop() || blocks.pop();
}

test('the first link still works, and new ones are the same', () => {
  expect(unpack(FIRST_LINK)).toBe(FIRST_PROGRAM);
  expect(pack(FIRST_PROGRAM)).toBe(FIRST_LINK);
});

test('any text comes out the way it went in', () => {
  for (const text of ['', 'a', '\n\n  \n', '```js\nlet a;\n```', 'Grüße, 日本語 👩‍👩‍👧 \u{10ffff}', '0'.repeat(3000), String.fromCharCode(...Array.from({ length: 500 }, (_, i) => i + 1))]) {
    expect(unpack(pack(text))).toBe(text);
  }
});

test('a link that was cut off or changed is not used', () => {
  for (const cut of [1, 2, 3, 4, 5, 50, 200, FIRST_LINK.length - 3]) {
    expect(unpack(FIRST_LINK.slice(0, -cut)), `without the last ${cut}`).toBe(null);
    expect(unpack(`${FIRST_LINK.slice(0, -cut - 1)}1`), `cut, but with the mark at the end, ${cut}`).toBe(null);
  }
  for (const at of [0, 1, 2, 3, 9, 100, FIRST_LINK.length - 4]) {
    const other = FIRST_LINK[at] === 'A' ? 'B' : 'A';
    expect(unpack(FIRST_LINK.slice(0, at) + other + FIRST_LINK.slice(at + 1)), `another letter at ${at}`).toBe(null);
  }
  for (const odd of ['', '1', 'start', '-----1', '%F0%9F1', FIRST_LINK.toLowerCase(), `${'_'.repeat(3000)}1`]) expect(unpack(odd), odd.slice(0, 20)).toBe(null);
});

test('what is in a link gives the same page again', () => {
  for (const { name, answers } of chats) {
    for (const [way, labels, above] of [['', true, true], ['without labels', false, true], ['without names', true, false]]) {
      const blocks = read(blocksOf(answers, { labels }).map((block) => (above ? block : { ...block, above: [] })));
      const programs = [...blocks.filter(({ kind }) => kind), ...projectsIn(blocks).filter(({ files }) => files.every(({ note }) => !note))];
      for (const program of programs) {
        const again = programIn(answerWith(program));
        const filesOf = ({ files = [] }) => files.map((file) => [file.name, file.code]);
        expect(filesOf(again), `${name} ${way}`).toEqual(filesOf(program));
        // With the names that a link has, files can find each other in another way than without.
        if (above) for (const isLive of [true, false]) expect(buildDoc(again, isLive), `${name} ${way}`).toBe(buildDoc(program, isLive));
      }
    }
  }
});

test('added styles go into their stylesheet', () => {
  const rule = '.square {\n  outline: 3px solid red;\n}';
  // The answer names the file without its folder.
  const added = projectsIn(read(blocksOf([...chat('react-vite').answers, `Put this into App.css:\n\`\`\`css\n${rule}\n\`\`\``]))).pop();
  expect(added.files.map(({ note }) => note)).toContain('added');
  const again = programIn(answerWith(added));
  expect(again.files).toHaveLength(added.files.length - 1);
  expect(again.files.find(({ role }) => role === 'style').code).toContain(`}\n\n${rule}`);
  expect(buildDoc(again, true)).toContain(rule);
});

test('a start file and the App it imports have different names', () => {
  const blocks = blocksOf(chat('react-vite').answers).map((block) => ({ ...block, above: [] }));
  expect(projectsIn(read(blocks)).pop().files.map(({ name }) => name)).toEqual(['main.jsx', 'App.jsx', 'components/Board.jsx', 'Square.jsx', 'utils/winner.js', 'App.css']);
});
