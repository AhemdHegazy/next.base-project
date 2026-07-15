import type { NavigateFunction } from 'react-router-dom';

/**
 * Follow a notification's link.
 *
 * In-app routes must navigate in place: the access token lives in sessionStorage
 * (see authService), and a tab opened with `noopener` starts with an empty one,
 * so the new tab would boot unauthenticated and bounce to /login.
 * Absolute links (report links) are external and still open in a new tab.
 */
export const followNotificationLink = (link: string, navigate: NavigateFunction): void => {
  if (/^https?:\/\//i.test(link)) {
    window.open(link, '_blank', 'noopener,noreferrer');
    return;
  }

  navigate(link);
};
