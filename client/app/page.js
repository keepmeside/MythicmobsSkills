'use client';

import styles from './page.module.css';
import { useGenerator } from './generator/useGenerator';
import { useSystemStatus } from '../lib/hooks/useSystemStatus';
import { Header } from './components/layout';
import { GeneratorForm, OutputPanel } from './components/features';
import { useToast } from './components/ui/Toast';
import { SKILL_TEMPLATES } from './data/templates';
import { useEffect } from 'react';

export default function HomePage() {
  const {
    outputs,
    diagnostics,
    isLoading,
    error,
    formData,
    jobInfo,
    feedbackState,
    handleGenerate,
    handleTemplateSelect,
    handleFeedback,
  } = useGenerator();

  const systemStatus = useSystemStatus();
  const { addToast } = useToast();

  // Show toast on error
  useEffect(() => {
    if (error) {
      addToast({
        type: 'error',
        title: 'Generation Failed',
        message: error,
      });
    }
  }, [error, addToast]);

  // Show toast on success
  useEffect(() => {
    const hasOutput = outputs?.yaml || outputs?.skillYaml || outputs?.mobYaml;
    if (hasOutput && !isLoading) {
      addToast({
        type: 'success',
        title: 'Generation Complete',
        message: 'Your MythicMobs configuration is ready!',
      });
    }
  }, [outputs?.yaml, outputs?.skillYaml, outputs?.mobYaml, isLoading, addToast]);

  return (
    <div className={styles.app}>
      <Header systemStatus={systemStatus} />

      <main className={styles.main}>
        <div className={styles.container}>
          {/* Hero Section */}
          <section className={styles.hero}>
            <h1 className={styles.heroTitle}>
              Create <span className={styles.highlight}>MythicMobs</span> Skills with AI
            </h1>
            <p className={styles.heroDescription}>
              Describe your skill idea and let AI generate production-ready YAML configurations.
              Powered by RAG knowledge from the official MythicMobs wiki.
            </p>
          </section>

          {/* Generator Section */}
          <section className={styles.generator}>
            <div className={styles.formColumn}>
              <GeneratorForm
                formData={formData}
                onSubmit={handleGenerate}
                isLoading={isLoading}
                templates={SKILL_TEMPLATES}
                onTemplateSelect={handleTemplateSelect}
              />
            </div>

            <div className={styles.outputColumn}>
              <OutputPanel
                outputs={outputs}
                diagnostics={diagnostics}
                isLoading={isLoading}
                error={error}
                jobInfo={jobInfo}
                onFeedback={handleFeedback}
                feedbackState={feedbackState}
              />
            </div>
          </section>

          {/* Features Section */}
          <section className={styles.features}>
            <div className={styles.feature}>
              <div className={styles.featureIcon}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                  <path d="M2 17l10 5 10-5" />
                  <path d="M2 12l10 5 10-5" />
                </svg>
              </div>
              <h3>Wiki-Enhanced</h3>
              <p>RAG-powered knowledge from official MythicMobs documentation</p>
            </div>
            <div className={styles.feature}>
              <div className={styles.featureIcon}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M9 12l2 2 4-4" />
                  <circle cx="12" cy="12" r="10" />
                </svg>
              </div>
              <h3>Auto-Validation</h3>
              <p>Automatic syntax checking and error correction</p>
            </div>
            <div className={styles.feature}>
              <div className={styles.featureIcon}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                </svg>
              </div>
              <h3>Production Ready</h3>
              <p>Copy-paste directly into your MythicMobs plugin</p>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className={styles.footer}>
        <p>MythicMobs Generator AI (MGA) &copy; {new Date().getFullYear()}</p>
      </footer>
    </div>
  );
}
