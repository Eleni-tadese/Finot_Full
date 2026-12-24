// Run after "expo export -p web". It renames one folder of the web build.
//
// Why: Expo writes the fonts, the icon fonts and some pictures to  dist/assets/node_modules/...
// Cloudflare Pages (and some other hosts) never upload a folder called "node_modules", so on the live site
// those files are missing: the app waits for its fonts forever and the page stays blank.
// Here the folder becomes  dist/assets/modules  and every address in the built files is changed to match.
//
// Usage: node scripts/fix-web-assets.js [dist]      (no packages needed)
const fs = require('fs');
const path = require('path');

const dist = path.resolve(process.argv[2] || 'dist');
const from = path.join(dist, 'assets', 'node_modules');
const to = path.join(dist, 'assets', 'modules');

if (!fs.existsSync(from)) {
  console.log('fix-web-assets: nothing to do (no assets/node_modules in ' + dist + ')');
  process.exit(0);
}
if (fs.existsSync(to)) fs.rmSync(to, { recursive: true });
fs.renameSync(from, to);

// every text file of the build may hold the old address (the JavaScript bundles, index.html, css)
let changed = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full !== to) walk(full); // the moved files themselves are fonts and pictures: leave them alone
    } else if (/\.(js|html|css|json|map)$/.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      if (text.includes('assets/node_modules/')) {
        fs.writeFileSync(full, text.split('assets/node_modules/').join('assets/modules/'));
        changed++;
      }
    }
  }
}
walk(dist);
console.log('fix-web-assets: assets/node_modules -> assets/modules, ' + changed + ' file(s) updated');
