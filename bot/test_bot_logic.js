/**
 * Автотесты логики извлечения e-mail из bot/Code.gs
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const codePath = path.join(__dirname, 'Code.gs');
const source = fs.readFileSync(codePath, 'utf8');

const sandbox = { console };
vm.createContext(sandbox);
vm.runInContext(source, sandbox);

const { extractEmails } = sandbox;

const cases = [
  ['Просто адрес', 'ivan@novaskill.ru', ['ivan@novaskill.ru']],
  ['Внутри фразы со знаком препинания', 'Моя почта: Maria.Ivanova+test@gmail.com, спасибо!', ['maria.ivanova+test@gmail.com']],
  ['С точкой в конце предложения', 'Отправьте сюда ceo@company.co.uk.', ['ceo@company.co.uk']],
  ['Несколько адресов в одном сообщении', 'Первый a@b.ru и второй c.d@sub.domain.org', ['a@b.ru', 'c.d@sub.domain.org']],
  ['Дубли в одном сообщении схлопываются', 'TEST@SITE.RU и снова test@site.ru', ['test@site.ru']],
  ['Без e-mail', 'Привет, это просто текст без почты', []],
  ['Некорректный адрес без домена', 'user@localhost', []],
  ['Некорректный адрес с двумя точками', 'bad..mail@example.com', []],
  ['Короткий TLD отклоняется', 'user@domain.c', []],
  ['Пустая строка', '', []],
];

let failed = 0;
for (const [name, input, expected] of cases) {
  const actual = extractEmails(input);
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name} -> ${JSON.stringify(actual)}`);
  if (!ok) {
    console.error(`  Expected: ${JSON.stringify(expected)}`);
    failed++;
  }
}

if (failed > 0) {
  process.exit(1);
}
console.log(`\nВсе ${cases.length} тестов парсера e-mail успешно пройдены!`);
