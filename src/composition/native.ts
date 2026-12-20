import { setNativeFiles } from '@kairos/ui/native-files';
import { isNativeApp, registerNativeAppEvents } from '@/infrastructure/device/native-app';
import { createNativeFiles } from '@/infrastructure/device/native-files';

/** Liga os recursos do aparelho. Na web não faz nada. */
export function setupNativeApp(): void {
  if (!isNativeApp()) {
    return;
  }
  setNativeFiles(createNativeFiles());
  registerNativeAppEvents();
}
