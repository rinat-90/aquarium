import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from './src/WebView';
import { isOurs, needsBackButton, whereToOpen } from './src/addresses';
import { answer, type Message } from './src/bridge';
import { APP_NAME, COLORS, SITE } from './src/config';
import { BackBar } from './src/BackBar';
import { NoConnection } from './src/NoConnection';
import { TabBar } from './src/TabBar';
import { useTurnedScreen } from './src/useTurnedScreen';
import { isTab, WIDEST_WITH_TABS } from './src/tabs';

/** The page says when it is ready. Without that, the app still opens after this long. */
const LONGEST_SPLASH_MS = 8000;

void SplashScreen.preventAutoHideAsync();
const hideSplash = () => void SplashScreen.hideAsync();

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return open;
}

/** The site in the app's window, with what a phone adds around it. */
function Site() {
  const web = useRef<WebView>(null);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const keyboardOpen = useKeyboardOpen();
  const [path, setPath] = useState('/');
  const [hasTabs, setHasTabs] = useState(false);
  // An aquarium that fills the screen, without the edges that other pages keep free.
  const [landscape, setLandscape] = useState(false);
  const [offline, setOffline] = useState(false);
  // Android can close the page to save memory. A new window is the only way back.
  const [windowNumber, setWindowNumber] = useState(0);
  const currentWindow = useRef(0);

  useTurnedScreen(landscape);

  useEffect(() => {
    const timer = setTimeout(hideSplash, LONGEST_SPLASH_MS);
    return () => clearTimeout(timer);
  }, []);

  const tellPage = useCallback((detail: object) => {
    // JSON inside a script, where these two characters would end a line.
    const json = JSON.stringify(detail)
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
    web.current?.injectJavaScript(
      `window.dispatchEvent(new CustomEvent('drawarium-app', { detail: ${json} })); true;`,
    );
  }, []);

  const onMessage = async ({ nativeEvent }: WebViewMessageEvent) => {
    if (!isOurs(nativeEvent.url, SITE)) return;
    let message: Message;
    try {
      message = JSON.parse(nativeEvent.data) as Message;
    } catch {
      return;
    }
    if (message.type === 'page') {
      setPath(message.path);
      hideSplash();
    } else if (message.type === 'tabs') {
      setHasTabs(message.shown);
    } else if (message.type === 'landscape') {
      setLandscape(message.on);
    } else {
      const { id } = message;
      try {
        tellPage({ type: 'answer', id, value: (await answer(message)) ?? null });
      } catch (error) {
        const text = error instanceof Error ? error.message : 'Something went wrong. Try again.';
        tellPage({ type: 'answer', id, error: text });
      }
    }
  };

  // The Back button of Android leaves the app only from the main pages.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (offline || path === '/' || isTab(path)) return false;
      web.current?.goBack();
      return true;
    });
    return () => back.remove();
  }, [offline, path]);

  const openAgain = () => {
    setOffline(false);
    setHasTabs(false);
    setLandscape(false);
    currentWindow.current += 1;
    setWindowNumber(currentWindow.current);
  };

  const showTabs = hasTabs && !offline && !keyboardOpen && width <= WIDEST_WITH_TABS;

  return (
    <View
      style={[
        styles.app,
        !landscape && {
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <StatusBar style="light" hidden={landscape} />
      {!offline && needsBackButton(path) && <BackBar onBack={() => web.current?.goBack()} />}
      <KeyboardAvoidingView
        style={styles.page}
        behavior="padding"
        enabled={Platform.OS === 'android'}
      >
        <WebView
          key={windowNumber}
          ref={web}
          source={{ uri: SITE }}
          style={styles.web}
          applicationNameForUserAgent={APP_NAME}
          onMessage={(event) => void onMessage(event)}
          onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
            if (isTopFrame === false) return true;
            const place = whereToOpen(url, SITE);
            if (place === 'outside') void Linking.openURL(url).catch(() => undefined);
            return place === 'here';
          }}
          originWhitelist={['*']}
          setSupportMultipleWindows={false}
          onLoadStart={() => {
            setHasTabs(false);
            setLandscape(false);
          }}
          onError={() => {
            // A window that was just replaced can still report its failure.
            if (windowNumber !== currentWindow.current) return;
            setOffline(true);
            setLandscape(false);
            hideSplash();
          }}
          renderError={() => <View style={styles.app} />}
          onContentProcessDidTerminate={openAgain}
          onRenderProcessGone={openAgain}
          mediaCapturePermissionGrantType="grantIfSameHostElseDeny"
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          allowsBackForwardNavigationGestures
          contentInsetAdjustmentBehavior="never"
          bounces={false}
          overScrollMode="never"
          domStorageEnabled
          webviewDebuggingEnabled={__DEV__}
        />
        {offline && <NoConnection onRetry={openAgain} />}
      </KeyboardAvoidingView>
      {showTabs ? (
        <TabBar
          path={path}
          bottom={insets.bottom}
          onOpen={(next) => tellPage({ type: 'go', path: next })}
        />
      ) : (
        <View style={{ height: keyboardOpen || landscape ? 0 : insets.bottom }} />
      )}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Site />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: COLORS.wall },
  page: { flex: 1 },
  web: { flex: 1, backgroundColor: COLORS.wall },
});
