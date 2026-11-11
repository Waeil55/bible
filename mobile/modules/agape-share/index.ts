import { requireOptionalNativeModule } from 'expo-modules-core';

/** Sends the verse picture straight to one app on iPhone. Missing on Android, web and older builds. */
type AgapeShare = {
  isInstalled(scheme: string): boolean;
  compose(service: string, uri: string, text: string, link: string): Promise<boolean>;
  facebook(uri: string, link: string): Promise<boolean>;
  whatsapp(uri: string): Promise<boolean>;
  saveAndOpen(uri: string, link: string): Promise<boolean>;
  copyAndOpen(uri: string, link: string): Promise<boolean>;
};

export default requireOptionalNativeModule<AgapeShare>('AgapeShare');
