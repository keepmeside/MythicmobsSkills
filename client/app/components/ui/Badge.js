'use client';

import styles from './Badge.module.css';

/**
 * Badge component
 * @param {Object} props
 * @param {'default'|'success'|'warning'|'error'|'info'|'accent'} [props.variant='default']
 * @param {'sm'|'md'} [props.size='md']
 */
export function Badge({
  variant = 'default',
  size = 'md',
  className = '',
  children,
  ...props
}) {
  const classes = [
    styles.badge,
    styles[variant],
    styles[size],
    className,
  ].filter(Boolean).join(' ');

  return (
    <span className={classes} {...props}>
      {children}
    </span>
  );
}
