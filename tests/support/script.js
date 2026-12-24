// The userscript is one closed function. This opens up the part that needs no page, so that
// single functions can be tested.
const { USERSCRIPT } = require('./venice');

const start = USERSCRIPT.indexOf("'use strict';");
const end = USERSCRIPT.indexOf("  const host = document.createElement('div');");
const names = ['splitJs', 'addBrakes', 'guessLang', 'previewKindFor', 'looksWhole', 'titleFor', 'errorReport', 'readBlock', 'readFiles', 'findProjects', 'projectTitle', 'buildDoc', 'pathMatch', 'projectText', 'answerWith', 'pack', 'unpack'];
const inPreview = ['placeOf', 'formatLog', 'formatCrash', 'wrapConsole', 'captureConsole', 'consolePage', 'readSource', 'runSnippet', 'installBrake', 'splitJs', 'addBrakes', 'moduleRunner', 'serveFiles', 'followLinks'];

module.exports = new Function('window', `${USERSCRIPT.slice(start, end)}\nreturn { ${names.join(', ')}, inPreview: { ${inPreview.join(', ')} } };`)({});
