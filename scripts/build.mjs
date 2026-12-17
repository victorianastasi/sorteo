import { mkdir, copyFile, cp } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
for (const file of ['index.html', 'styles.css', 'app.js']) await copyFile(file, `dist/${file}`);
for (const directory of ['assets', 'lib']) await cp(directory, `dist/${directory}`, { recursive: true });
console.log('Listo: sitio estático generado en dist/');
