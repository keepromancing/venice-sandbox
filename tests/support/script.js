// The userscript is one closed function. This opens up the part that needs no page, so that
// single functions can be tested.
const { USERSCRIPT } = require('./venice');

const start = USERSCRIPT.indexOf("'use strict';");
const end = USERSCRIPT.indexOf("  const host = document.createElement('div');");
const names = ['splitJs', 'addBrakes', 'detectLang', 'guessLang', 'previewKindFor', 'looksWhole', 'titleFor', 'errorReport'];

module.exports = new Function('window', `${USERSCRIPT.slice(start, end)}\nreturn { ${names.join(', ')} };`)({});
