'use client';

import { createContext, useContext, useState } from 'react';
import styles from './Tabs.module.css';

const TabsContext = createContext(null);

/**
 * Tabs container
 */
export function Tabs({ defaultValue, value, onValueChange, children, className = '' }) {
  const [internalValue, setInternalValue] = useState(defaultValue);
  const activeValue = value ?? internalValue;

  const handleChange = (newValue) => {
    if (onValueChange) {
      onValueChange(newValue);
    } else {
      setInternalValue(newValue);
    }
  };

  return (
    <TabsContext.Provider value={{ value: activeValue, onChange: handleChange }}>
      <div className={`${styles.tabs} ${className}`}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

/**
 * Tab list container
 */
export function TabsList({ children, className = '' }) {
  return (
    <div className={`${styles.list} ${className}`} role="tablist">
      {children}
    </div>
  );
}

/**
 * Individual tab trigger
 */
export function TabsTrigger({ value, children, className = '', disabled = false }) {
  const context = useContext(TabsContext);
  const isActive = context?.value === value;

  const classes = [
    styles.trigger,
    isActive && styles.active,
    disabled && styles.disabled,
    className,
  ].filter(Boolean).join(' ');

  return (
    <button
      className={classes}
      role="tab"
      aria-selected={isActive}
      disabled={disabled}
      onClick={() => !disabled && context?.onChange(value)}
    >
      {children}
    </button>
  );
}

/**
 * Tab content panel
 */
export function TabsContent({ value, children, className = '' }) {
  const context = useContext(TabsContext);
  const isActive = context?.value === value;

  if (!isActive) return null;

  return (
    <div className={`${styles.content} ${className}`} role="tabpanel">
      {children}
    </div>
  );
}
