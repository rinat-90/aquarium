import * as AppleAuthentication from 'expo-apple-authentication';
import { isDevice } from 'expo-device';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { Platform, Share } from 'react-native';
import { isOurs, readSignIn, safeFileName } from './addresses';
import { SITE } from './config';

/**
 * What the site asks the phone to do. The other side is apps/web/src/lib/phone-app.ts.
 * The site is updated any day and the app only through the stores, so a request that
 * is already here must keep working the way it does.
 */
export type Request =
  | { type: 'google'; challenge: string; email?: string }
  | { type: 'apple'; challenge: string; email?: string }
  | { type: 'photo' }
  | { type: 'share-link'; title: string; url: string }
  | { type: 'share-file'; name: string; mimeType: string; base64: string }
  | { type: 'print'; url: string }
  | { type: 'save'; url: string; name: string };

export type Message =
  | { type: 'page'; path: string }
  | { type: 'tabs'; shown: boolean }
  | { type: 'landscape'; on: boolean }
  | (Request & { id: string });

const SIGNED_IN = 'drawarium://signed-in';
/** Plenty for cutting out a drawing, and light enough for an old phone. */
const LONGEST_SIDE = 2400;

async function signInWithBrowser(provider: 'google' | 'apple', challenge: string, email?: string) {
  const params = new URLSearchParams({ provider, challenge, ...(email ? { email } : {}) });
  const result = await WebBrowser.openAuthSessionAsync(
    `${SITE}/api/app-sign-in/start?${params}`,
    SIGNED_IN,
  );
  return result.type === 'success' ? readSignIn(result.url) : { error: 'access_denied' };
}

/** An iPhone has its own window for this. Android has none, so it uses the browser. */
async function signInWithApple(challenge: string, email?: string) {
  if (!(await AppleAuthentication.isAvailableAsync())) {
    return signInWithBrowser('apple', challenge, email);
  }
  const { FULL_NAME, EMAIL } = AppleAuthentication.AppleAuthenticationScope;
  try {
    const answer = await AppleAuthentication.signInAsync({
      requestedScopes: [FULL_NAME, EMAIL],
      nonce: challenge,
    });
    return {
      identityToken: answer.identityToken,
      appleCode: answer.authorizationCode,
      firstName: answer.fullName?.givenName ?? undefined,
      lastName: answer.fullName?.familyName ?? undefined,
    };
  } catch (error) {
    const cancelled = (error as { code?: string }).code === 'ERR_REQUEST_CANCELED';
    return { error: cancelled ? 'access_denied' : 'failed' };
  }
}

async function takePhoto() {
  // Opening the camera of an iPhone simulator closes the whole app.
  if (!isDevice) throw new Error('A simulator has no camera. Choose a photo.');
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) {
    throw new Error("Allow the camera for Drawarium in your phone's settings, or choose a photo.");
  }
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  const photo = result.canceled ? undefined : result.assets[0];
  if (!photo) return null;

  const context = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > LONGEST_SIDE) {
    context.resize(photo.width > photo.height ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE });
  }
  const image = await context.renderAsync();
  const { base64 } = await image.saveAsync({
    base64: true,
    compress: 0.9,
    format: SaveFormat.JPEG,
  });
  if (!base64) throw new Error('The photo could not be read. Try again.');
  return { base64, mimeType: 'image/jpeg' };
}

async function shareFile(name: string, mimeType: string, fill: (file: File) => unknown) {
  const file = new File(Paths.cache, safeFileName(name));
  if (file.exists) file.delete();
  await fill(file);
  await Sharing.shareAsync(file.uri, { mimeType });
}

/** Only files of our own site. */
function checkOurs(url: string) {
  if (!isOurs(url, SITE)) throw new Error('This file is not from Drawarium.');
}

export async function answer(request: Request): Promise<unknown> {
  switch (request.type) {
    case 'google':
      return signInWithBrowser('google', request.challenge, request.email);
    case 'apple':
      return signInWithApple(request.challenge, request.email);
    case 'photo':
      return takePhoto();
    case 'share-link':
      // Android ignores the address and shares only the message.
      await Share.share(
        Platform.OS === 'ios'
          ? { url: request.url }
          : { message: request.url, title: request.title },
        { dialogTitle: request.title },
      );
      return;
    case 'share-file':
      return shareFile(request.name, request.mimeType, (file) =>
        file.write(request.base64, { encoding: 'base64' }),
      );
    case 'print':
      checkOurs(request.url);
      await Print.printAsync({ uri: request.url });
      return;
    case 'save':
      checkOurs(request.url);
      return shareFile(request.name, 'application/pdf', (file) =>
        File.downloadFileAsync(request.url, file),
      );
    default:
      throw new Error('Update the Drawarium app to do this.');
  }
}
