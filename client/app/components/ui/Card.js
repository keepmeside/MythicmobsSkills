'use client';

import styles from './Card.module.css';

/**
 * Card component with variants
 * @param {Object} props
 * @param {'default'|'elevated'|'glass'} [props.variant='default']
 * @param {string} [props.className]
 * @param {React.ReactNode} props.children
 */
export function Card({
  variant = 'default',
  className = '',
  children,
  ...props
}) {
  const classes = [
    styles.card,
    styles[variant],
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={classes} {...props}>
      {children}
    </div>
  );
}

/**
 * Card Header
 */
export function CardHeader({ className = '', children, ...props }) {
  return (
    <div className={`${styles.header} ${className}`} {...props}>
      {children}
    </div>
  );
}

/**
 * Card Title
 */
export function CardTitle({ className = '', children, ...props }) {
  return (
    <h3 className={`${styles.title} ${className}`} {...props}>
      {children}
    </h3>
  );
}

/**
 * Card Description
 */
export function CardDescription({ className = '', children, ...props }) {
  return (
    <p className={`${styles.description} ${className}`} {...props}>
      {children}
    </p>
  );
}

/**
 * Card Content
 */
export function CardContent({ className = '', children, ...props }) {
  return (
    <div className={`${styles.content} ${className}`} {...props}>
      {children}
    </div>
  );
}

/**
 * Card Footer
 */
export function CardFooter({ className = '', children, ...props }) {
  return (
    <div className={`${styles.footer} ${className}`} {...props}>
      {children}
    </div>
  );
}
