// The app passes the theme in the page address; anything else means dark.
export function themeOf(fragment: string): 'light' | 'dark' {
  return new URLSearchParams(fragment).get('theme') === 'light' ? 'light' : 'dark';
}
