import { words } from './src/assistant.js';
for (const s of ['7.5 مجم','5 مجم','50 مجم','30','شمس']) console.log(JSON.stringify(s), '-> words', JSON.stringify(words(s)));
