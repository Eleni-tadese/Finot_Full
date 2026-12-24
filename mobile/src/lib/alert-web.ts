import { Alert, Platform, type AlertButton } from 'react-native';

// In a BROWSER the phone's dialog (Alert.alert) does not exist: React Native's web version does nothing at all,
// so every "Are you sure?" button would silently do nothing. This file gives the browser a working one, built
// on the browser's own windows (confirm = OK / Cancel, alert = OK). On a phone this file changes nothing.
//
// It is imported once, in app/_layout.tsx, before any screen is drawn.
if (Platform.OS === 'web') {
  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const cancel = buttons?.find((b) => b.style === 'cancel');
    const action = buttons?.find((b) => b.style !== 'cancel');
    if (!buttons || buttons.length <= 1) {
      // one button (or none): a message to read, then its action
      window.alert(text);
      (buttons?.[0] ?? action)?.onPress?.();
      return;
    }
    // two buttons: OK runs the action, Cancel runs the cancel button (usually nothing)
    if (window.confirm(text)) action?.onPress?.();
    else cancel?.onPress?.();
  };
}
