/**
 * The theme's first-paint script, kept apart from lib/theme.ts (which uses
 * React hooks) so the server-rendered root layout can import it.
 */
/** Runs in <head> before paint: saved choice, else the system setting. The landing page is always light. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem('theme');if(location.pathname==='/'){t='light'}else if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-theme',t)}catch(e){}`;
