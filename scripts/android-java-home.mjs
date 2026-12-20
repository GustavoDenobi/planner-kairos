import { existsSync, readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** O Capacitor 8 pede Java 21, e o Gradle 8.14 vai só até o 24 (o Android Studio novo traz o 25). */
const MIN = 21;
const MAX = 24;

function majorVersion(home) {
  try {
    const release = readFileSync(path.join(home, 'release'), 'utf8');
    return Number(release.match(/JAVA_VERSION="(\d+)/)?.[1] ?? 0);
  } catch {
    return 0;
  }
}

/** Java compatível com o build: o definido no ambiente, os baixados pelo Android Studio ou o dele. */
export function findJavaHome() {
  const downloaded = path.join(os.homedir(), '.jdks');
  const candidates = [
    process.env.ANDROID_JAVA_HOME,
    process.env.JAVA_HOME,
    ...(existsSync(downloaded)
      ? readdirSync(downloaded).map((name) => path.join(downloaded, name))
      : []),
    'C:/Program Files/Android/Android Studio/jbr',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
  ].filter(Boolean);

  const found = candidates.find((home) => {
    const version = majorVersion(home);
    return version >= MIN && version <= MAX;
  });
  if (!found) {
    throw new Error(
      `Java ${MIN} não encontrado. No Android Studio: Settings → Build Tools → Gradle → Gradle JDK → Download JDK.`,
    );
  }
  return found;
}
