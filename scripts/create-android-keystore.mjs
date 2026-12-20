/**
 * Cria a chave de envio da Play Store. Uso (num terminal): npm run android:keystore
 * A senha é digitada aqui e fica só em `android/keystore.properties`, fora do Git.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { findJavaHome } from './android-java-home.mjs';

const STORE = 'android/planner-upload.jks';
const PROPERTIES = 'android/keystore.properties';
const ALIAS = 'planner-upload';

function askPassword(label) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(label);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\u0003') {
          stdout.write('\n');
          process.exit(130);
        }
        if (char === '\r' || char === '\n') {
          stdin.off('data', onData);
          stdin.setRawMode(false);
          stdin.pause();
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u007f' || char === '\b') {
          value = value.slice(0, -1);
        } else {
          value += char;
        }
      }
    };
    stdin.on('data', onData);
  });
}

for (const file of [STORE, PROPERTIES]) {
  if (existsSync(file)) {
    console.error(`${file} já existe. Nada foi alterado: trocar a chave impede novos envios à loja.`);
    process.exit(1);
  }
}
if (!process.stdin.isTTY) {
  console.error('Rode este comando num terminal, para digitar a senha.');
  process.exit(1);
}

const password = await askPassword('Senha da chave (mínimo 8, só letras e números): ');
if (!/^[A-Za-z0-9]{8,}$/.test(password)) {
  console.error('Use pelo menos 8 letras ou números, sem acentos nem símbolos.');
  process.exit(1);
}
if ((await askPassword('Repita a senha: ')) !== password) {
  console.error('As senhas não são iguais.');
  process.exit(1);
}

const keytool = path.join(
  findJavaHome(),
  'bin',
  process.platform === 'win32' ? 'keytool.exe' : 'keytool',
);
const { status } = spawnSync(
  keytool,
  [
    '-genkeypair',
    ...['-keystore', STORE, '-alias', ALIAS],
    ...['-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000'],
    ...['-dname', 'CN=Planner Musical, O=d9Digital, C=BR'],
    ...['-storepass:env', 'PLANNER_KEY_PASSWORD', '-keypass:env', 'PLANNER_KEY_PASSWORD'],
  ],
  { stdio: 'inherit', env: { ...process.env, PLANNER_KEY_PASSWORD: password } },
);
if (status !== 0) {
  process.exit(status ?? 1);
}

writeFileSync(
  PROPERTIES,
  [
    'storeFile=planner-upload.jks',
    `storePassword=${password}`,
    `keyAlias=${ALIAS}`,
    `keyPassword=${password}`,
    '',
  ].join('\n'),
  { mode: 0o600 },
);
console.log(`\nChave criada: ${STORE}`);
console.log('Guarde uma cópia desse arquivo e a senha fora deste computador.');
