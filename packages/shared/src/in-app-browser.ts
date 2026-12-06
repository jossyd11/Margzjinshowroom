/**
 * Detects social-app in-app browsers (Instagram, TikTok, Facebook, X, Snapchat, LinkedIn, Pinterest, LINE) and Android WebViews.
 * Google blocks OAuth sign-in inside these ("disallowed_useragent"), so the UI offers email sign-in or "open in your browser" instead.
 */
export function isInAppBrowser(ua: string): boolean {
  if (!ua) return false;
  return /Instagram|FBAN|FBAV|FB_IAB|FBIOS|TikTok|musical_ly|BytedanceWebview|Bytedance|Snapchat|Twitter|LinkedInApp|Pinterest|Line\/|MicroMessenger|; wv\)|\bwv\b.*Version\/[\d.]+ Chrome/i.test(ua);
}
/** Phones and tablets, where popups are unreliable and a full-page redirect is safer. */
export function isMobileBrowser(ua: string): boolean {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}
