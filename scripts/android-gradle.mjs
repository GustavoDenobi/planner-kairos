/** Roda o Gradle do app Android com o Java do Android Studio. Uso: node scripts/android-gradle.mjs assembleDebug */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { findJavaHome } from './android-java-home.mjs';

const tasks = process.argv.slice(2);
if (tasks.includes('bundleRelease') && !existsSync('android/keystore.properties')) {
  console.error('Falta a chave de assinatura. Rode antes: npm run android:keystore');
  process.exit(1);
}

const env = { ...process.env, JAVA_HOME: findJavaHome() };
const sdk = path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk');
if (!env.ANDROID_HOME && existsSync(sdk)) {
  env.ANDROID_HOME = sdk;
}

const isWindows = process.platform === 'win32';
const { status } = spawnSync(isWindows ? '.\\gradlew.bat' : './gradlew', tasks, {
  cwd: path.resolve('android'),
  env,
  stdio: 'inherit',
  shell: isWindows,
});
if (status === 0) {
  const outputs = {
    assembleDebug: 'android/app/build/outputs/apk/debug/app-debug.apk',
    bundleRelease: 'android/app/build/outputs/bundle/release/app-release.aab',
  };
  for (const task of tasks.filter((name) => outputs[name])) {
    console.log(`\nPronto: ${outputs[task]}`);
  }
}
process.exit(status ?? 1);
