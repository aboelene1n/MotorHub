const fs = require('fs');
const path = require('path');
const root = require('swagger-ui-dist').getAbsoluteFSPath();
const names = [
  'swagger-ui.css',
  'swagger-ui-bundle.js',
  'swagger-ui-standalone-preset.js',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'oauth2-redirect.html',
];
const assets = Object.fromEntries(
  names.map((name) => [name, fs.readFileSync(path.join(root, name)).toString('base64')]),
);
fs.writeFileSync(path.join(__dirname, '../docs/swaggerAssets.json'), JSON.stringify(assets));
console.log('Prepared local API documentation assets.');
