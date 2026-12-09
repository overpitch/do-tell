Rebuilds web/vendor/codemirror.js (the editor library, kept in the repo so Tell works offline).
Only needed to update CodeMirror:  npm install && npx esbuild entry.js --bundle --format=esm --minify --outfile=../web/vendor/codemirror.js
