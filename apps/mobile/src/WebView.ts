import type { ComponentType, ElementRef, Ref } from 'react';
import { WebView as NativeWebView } from 'react-native-webview';
import type { AndroidWebViewProps, IOSWebViewProps } from 'react-native-webview/lib/WebViewTypes';

export type WebView = ElementRef<typeof NativeWebView>;

/** The library's own types do not fit this version of React. */
export const WebView = NativeWebView as unknown as ComponentType<
  Omit<IOSWebViewProps & AndroidWebViewProps, 'ref'> & { ref?: Ref<WebView> }
>;

export type { WebViewMessageEvent } from 'react-native-webview';
