import type { ComponentProps } from 'react';

export function AdminLink({ href, ...props }: ComponentProps<'a'> & { href: string }) {
  return <a {...props} href={href} onClick={event => {
    props.onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      (props.target && props.target !== '_self') || props.download !== undefined) return;

    const destination = new URL(event.currentTarget.href);
    if (destination.origin !== window.location.origin) return;
    event.preventDefault();
    if (destination.href !== window.location.href) window.history.pushState(null, '', destination);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }} />;
}
