import { asksOf } from './src/assistant.js';
for (const q of ['عايز سكر وشاي وبنادول','هات سكر وشاي وبنادول','عايز 3 سكر و2 شاي']) {
  console.log(q, '=>', JSON.stringify(asksOf(q)));
}
