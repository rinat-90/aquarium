import React from 'react';
import { WebView as NativeWebView } from 'react-native-webview';
import type {
  IOSWebViewProps,
  AndroidWebViewProps,
} from 'react-native-webview/lib/WebViewTypes';

export type WebView = React.ElementRef<typeof NativeWebView>;

type Props = IOSWebViewProps &
  Pick<AndroidWebViewProps, 'domStorageEnabled'> & {
    ref?: React.Ref<WebView>;
  };

export const WebView =
  NativeWebView as unknown as React.ComponentType<Props>;

export type { WebViewMessageEvent } from 'react-native-webview';

export default WebView;
