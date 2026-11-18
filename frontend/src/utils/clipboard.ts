import { Clipboard } from '@wailsio/runtime';

/**
 * Copies text to the clipboard. Tries the web Clipboard API first and falls
 * back to the native Wails clipboard (WebKitGTK may refuse navigator.clipboard).
 * Resolves to true only when one of the two actually succeeded.
 */
export async function copyText(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // fall through to native clipboard
  }
  try {
    await Clipboard.SetText(text);
    return true;
  } catch {
    return false;
  }
}
