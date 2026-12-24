// Keeps a snippet exactly as written, without the line break after the opening quote.
exports.code = ({ raw }) => raw[0].slice(1).replace(/\\([`$])/g, '$1');
