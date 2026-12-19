// The app names the theme in the page address; Auto follows that, never the device, and is dark when it is missing.
export function appTheme(theme: string): 'light' | 'dark' {
  return theme === 'light' ? 'light' : 'dark';
}

export function isLight(pref: string, appValue: string): boolean {
  if (pref === 'light') return true;
  if (pref === 'dark') return false;
  return appTheme(appValue) === 'light';
}
