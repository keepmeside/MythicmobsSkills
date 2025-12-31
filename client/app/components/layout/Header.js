'use client';

import { useEffect } from 'react';
import styles from './Header.module.css';
import { Badge } from '../ui';

/**
 * Application header with branding and status
 */
export function Header({ systemStatus }) {
  // systemStatus returns { health, mcp, loading, error }
  // health.ok indicates server is reachable
  const isConnected = systemStatus?.health?.ok || systemStatus?.health?.status === 'ok';
  const cacheStatus = systemStatus?.health?.cache || systemStatus?.health?.status?.cache;

  // Debug: log when systemStatus changes
  useEffect(() => {
    console.log('[Header] systemStatus updated:', {
      loading: systemStatus?.loading,
      health: systemStatus?.health,
      isConnected,
      cacheStatus
    });
  }, [systemStatus, isConnected, cacheStatus]);

  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        <div className={styles.logo}>
          <svg viewBox="0 0 32 32" fill="none">
            <rect width="32" height="32" rx="8" fill="url(#logoGradient)" />
            <path
              d="M16 6L8 10v12l8 4 8-4V10l-8-4z"
              stroke="white"
              strokeWidth="1.5"
              fill="none"
            />
            <path
              d="M16 14l-4-2v6l4 2 4-2v-6l-4 2z"
              fill="white"
              opacity="0.9"
            />
            <defs>
              <linearGradient id="logoGradient" x1="0" y1="0" x2="32" y2="32">
                <stop offset="0%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#6366f1" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div className={styles.brandText}>
          <h1 className={styles.title}>MythicMobs Generator</h1>
          <span className={styles.subtitle}>AI-Powered Skill Creator</span>
        </div>
      </div>

      <div className={styles.status}>
        <Badge variant={isConnected ? 'success' : (systemStatus?.loading ? 'warning' : 'error')} size="sm">
          {systemStatus?.loading ? 'Connecting...' : (isConnected ? 'Connected' : 'Disconnected')}
        </Badge>
        {cacheStatus === 'connected' && (
          <Badge variant="info" size="sm">Cache Active</Badge>
        )}
      </div>
    </header>
  );
}
