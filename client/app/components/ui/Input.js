'use client';

import { forwardRef } from 'react';
import styles from './Input.module.css';

/**
 * Input component
 * @param {Object} props
 * @param {string} [props.label]
 * @param {string} [props.error]
 * @param {string} [props.hint]
 * @param {React.ReactNode} [props.icon]
 * @param {boolean} [props.fullWidth]
 */
export const Input = forwardRef(function Input({
  label,
  error,
  hint,
  icon,
  fullWidth = true,
  className = '',
  ...props
}, ref) {
  const wrapperClasses = [
    styles.wrapper,
    fullWidth && styles.fullWidth,
    error && styles.hasError,
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={wrapperClasses}>
      {label && <label className={styles.label}>{label}</label>}
      <div className={styles.inputWrapper}>
        {icon && <span className={styles.icon}>{icon}</span>}
        <input
          ref={ref}
          className={styles.input}
          {...props}
        />
      </div>
      {hint && !error && <span className={styles.hint}>{hint}</span>}
      {error && <span className={styles.error}>{error}</span>}
    </div>
  );
});

/**
 * Textarea component
 */
export const Textarea = forwardRef(function Textarea({
  label,
  error,
  hint,
  fullWidth = true,
  rows = 4,
  className = '',
  ...props
}, ref) {
  const wrapperClasses = [
    styles.wrapper,
    fullWidth && styles.fullWidth,
    error && styles.hasError,
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={wrapperClasses}>
      {label && <label className={styles.label}>{label}</label>}
      <textarea
        ref={ref}
        className={styles.textarea}
        rows={rows}
        {...props}
      />
      {hint && !error && <span className={styles.hint}>{hint}</span>}
      {error && <span className={styles.error}>{error}</span>}
    </div>
  );
});

/**
 * Select component
 */
export const Select = forwardRef(function Select({
  label,
  error,
  hint,
  options = [],
  placeholder,
  fullWidth = true,
  className = '',
  ...props
}, ref) {
  const wrapperClasses = [
    styles.wrapper,
    fullWidth && styles.fullWidth,
    error && styles.hasError,
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={wrapperClasses}>
      {label && <label className={styles.label}>{label}</label>}
      <div className={styles.selectWrapper}>
        <select ref={ref} className={styles.select} {...props}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <span className={styles.selectIcon}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </div>
      {hint && !error && <span className={styles.hint}>{hint}</span>}
      {error && <span className={styles.error}>{error}</span>}
    </div>
  );
});
