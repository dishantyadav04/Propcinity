import { createHash } from 'node:crypto'

/**
 * Single source of truth for the pre-hydration theme + splash initialization script
 * rendered in `app/layout.tsx` and hashed into `Content-Security-Policy-Report-Only`
 * inside `next.config.ts`. Keeping both in sync ensures the SHA-256 CSP hash never drifts.
 */
export const INLINE_THEME_AND_SPLASH_SCRIPT =
  `(function(){try{var t=localStorage.getItem('propcinity_theme');var prefersDark=t===null&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||prefersDark){document.documentElement.classList.add('dark');document.documentElement.setAttribute('data-theme','dark');}var p=location.pathname;var h=location.hostname.toLowerCase();if(sessionStorage.getItem('propcinity_splash_seen')==='1'||h.indexOf('admin.')===0||h.indexOf('agent.')===0||p==='/admin'||p.indexOf('/admin/')===0||p==='/agent'||p.indexOf('/agent/')===0||p==='/auth'||p.indexOf('/auth/')===0){document.documentElement.setAttribute('data-splash','done');}}catch(e){}})();`

export function getInlineThemeScriptCspHash(): string {
  const digest = createHash('sha256').update(INLINE_THEME_AND_SPLASH_SCRIPT, 'utf8').digest('base64')
  return `'sha256-${digest}'`
}
