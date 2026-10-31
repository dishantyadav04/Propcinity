/**
 * Auth entry points shared by the header, bottom nav and auth pages.
 *
 * The auth pages read `next` (not `redirect`), and the callback route only
 * honours same-origin paths, so always pass an app-relative path.
 */
export const AUTH_SIGNUP_HREF = '/auth/signup';
export const AUTH_SIGNIN_HREF = '/auth/signin';

/** Guest entry point for AI Chat — signs up, then lands back on /ai-chat. */
export const GUEST_AI_CHAT_HREF = `${AUTH_SIGNUP_HREF}?next=/ai-chat`;
