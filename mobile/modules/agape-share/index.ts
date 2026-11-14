import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * Sends the verse picture to another app. Missing on web and on builds made before this module.
 * iPhone: isInstalled(scheme), sheet, whatsapp, instagram. Android: isInstalled(package), installedPackage, sendTo.
 */
type AgapeShare = {
  isInstalled(idOrScheme: string): boolean;
  /** iPhone: the share sheet with the picture itself in it (Facebook gets the picture without the words); true once an app was picked. */
  sheet?(uri: string, text: string): Promise<boolean>;
  /** iPhone: WhatsApp's own "open in" with the picture. */
  whatsapp?(uri: string): Promise<boolean>;
  /** iPhone: saves to Photos and opens Instagram on that photo. */
  instagram?(uri: string): Promise<boolean>;
  /** Android: the first installed package of these, or null. */
  installedPackage?(packages: string[]): string | null;
  /** Android: SEND straight into that package with a content:// picture. */
  sendTo?(pkg: string, contentUri: string, text: string): Promise<boolean>;
};

export default requireOptionalNativeModule<AgapeShare>('AgapeShare');
