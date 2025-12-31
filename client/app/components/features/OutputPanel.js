'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import styles from './OutputPanel.module.css';
import { Button, Card, CardHeader, CardTitle, CardContent, Badge, Tabs, TabsList, TabsTrigger, TabsContent } from '../ui';
import { FeedbackPanel } from './FeedbackPanel';

// Lazy load CodeMirror to avoid SSR issues
const CodeMirror = dynamic(
  () => import('@uiw/react-codemirror').then((mod) => mod.default),
  { ssr: false, loading: () => <div className={styles.editorLoading}>Loading editor...</div> }
);

/**
 * Output panel showing generated YAML and quality metrics
 */
export function OutputPanel({
  outputs,
  diagnostics,
  isLoading,
  error,
  jobInfo,
  onFeedback,
  feedbackState = { isSubmitting: false, hasSubmitted: false },
}) {
  const [activeTab, setActiveTab] = useState('skill');
  const [copied, setCopied] = useState(false);

  // Extract YAML outputs
  const skillYaml = outputs?.skillYaml || '';
  const mobYaml = outputs?.mobYaml || '';
  const hasSkill = skillYaml.length > 0;
  const hasMob = mobYaml.length > 0;
  const hasOutput = hasSkill || hasMob;

  const qualityScore = outputs?.evaluation?.score ?? outputs?.qualityScore?.score;
  const fixReport = outputs?.fixReport;

  // Get current yaml based on active tab
  const getCurrentYaml = () => {
    if (activeTab === 'mob' && hasMob) return mobYaml;
    return skillYaml;
  };

  const handleCopy = async () => {
    const yaml = getCurrentYaml();
    if (!yaml) return;
    try {
      await navigator.clipboard.writeText(yaml);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error('Copy failed:', e);
    }
  };

  const handleCopyAll = async () => {
    const allYaml = [skillYaml, mobYaml].filter(Boolean).join('\n\n---\n\n');
    if (!allYaml) return;
    try {
      await navigator.clipboard.writeText(allYaml);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error('Copy failed:', e);
    }
  };

  const handleDownload = () => {
    const allYaml = [skillYaml, mobYaml].filter(Boolean).join('\n\n---\n\n');
    if (!allYaml) return;
    const blob = new Blob([allYaml], { type: 'text/yaml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mythicmobs-config.yml';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Loading state
  if (isLoading) {
    return (
      <Card variant="glass" className={styles.card}>
        <CardContent>
          <div className={styles.loadingState}>
            <div className={styles.spinner} />
            <div className={styles.loadingText}>
              <span className={styles.loadingTitle}>Generating...</span>
              {jobInfo?.step && (
                <span className={styles.loadingStep}>{jobInfo.step}</span>
              )}
              {jobInfo?.percent > 0 && (
                <div className={styles.progressBar}>
                  <div
                    className={styles.progressFill}
                    style={{ width: `${jobInfo.percent}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Error state
  if (error) {
    return (
      <Card variant="glass" className={styles.card}>
        <CardContent>
          <div className={styles.errorState}>
            <svg className={styles.errorIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <path d="M15 9l-6 6M9 9l6 6" />
            </svg>
            <span className={styles.errorTitle}>Generation Failed</span>
            <span className={styles.errorMessage}>{error}</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Empty state
  if (!hasOutput) {
    return (
      <Card variant="glass" className={styles.card}>
        <CardContent>
          <div className={styles.emptyState}>
            <svg className={styles.emptyIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M14.5 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V7.5L14.5 2z" />
              <polyline points="14,2 14,8 20,8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <line x1="10" y1="9" x2="8" y2="9" />
            </svg>
            <span className={styles.emptyTitle}>No Output Yet</span>
            <span className={styles.emptyMessage}>
              Fill in the form and click Generate to create your MythicMobs configuration
            </span>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Result state
  return (
    <Card variant="glass" className={styles.card}>
      <CardHeader className={styles.header}>
        <div className={styles.headerLeft}>
          <CardTitle>Generated Output</CardTitle>
          {qualityScore !== undefined && (
            <QualityBadge score={qualityScore} />
          )}
        </div>
        <div className={styles.headerActions}>
          <Button variant="ghost" size="sm" onClick={handleCopy}>
            {copied ? '✓ Copied' : 'Copy'}
          </Button>
          {hasSkill && hasMob && (
            <Button variant="ghost" size="sm" onClick={handleCopyAll}>
              Copy All
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={handleDownload}>
            Download
          </Button>
        </div>
      </CardHeader>
      <CardContent className={styles.content}>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            {hasSkill && <TabsTrigger value="skill">Skill YAML</TabsTrigger>}
            {hasMob && <TabsTrigger value="mob">Mob YAML</TabsTrigger>}
            {fixReport && <TabsTrigger value="fixes">Fixes</TabsTrigger>}
            {diagnostics && <TabsTrigger value="info">Info</TabsTrigger>}
          </TabsList>

          {hasSkill && (
            <TabsContent value="skill">
              <div className={styles.editorWrapper}>
                <CodeMirror
                  value={skillYaml}
                  height="400px"
                  theme="dark"
                  editable={false}
                  basicSetup={{
                    lineNumbers: true,
                    highlightActiveLineGutter: false,
                    foldGutter: false,
                  }}
                />
              </div>
            </TabsContent>
          )}

          {hasMob && (
            <TabsContent value="mob">
              <div className={styles.editorWrapper}>
                <CodeMirror
                  value={mobYaml}
                  height="400px"
                  theme="dark"
                  editable={false}
                  basicSetup={{
                    lineNumbers: true,
                    highlightActiveLineGutter: false,
                    foldGutter: false,
                  }}
                />
              </div>
            </TabsContent>
          )}

          {fixReport && (
            <TabsContent value="fixes">
              <div className={styles.fixReport}>
                <h4>Auto-Fix Report</h4>
                <p>Issues fixed: {fixReport.fixedCount || 0}</p>
                {fixReport.fixes?.map((fix, i) => (
                  <div key={i} className={styles.fixItem}>
                    <Badge variant="warning" size="sm">{fix.type}</Badge>
                    <span>{fix.description}</span>
                  </div>
                ))}
              </div>
            </TabsContent>
          )}

          {diagnostics && (
            <TabsContent value="info">
              <div className={styles.diagnostics}>
                {/* Intent */}
                <div className={styles.diagItem}>
                  <span className={styles.diagLabel}>Intent:</span>
                  <Badge variant="accent">{diagnostics.intent || 'skill'}</Badge>
                </div>

                {/* Models */}
                {diagnostics.models && (
                  <div className={styles.diagItem}>
                    <span className={styles.diagLabel}>Models:</span>
                    <span className={styles.diagValue}>
                      {Object.entries(diagnostics.models).map(([k, v]) => (
                        <Badge key={k} variant="default" size="sm">
                          {k}: {v?.split('-')[1] || v}
                        </Badge>
                      ))}
                    </span>
                  </div>
                )}

                {/* Wiki Sources - Expanded View */}
                {diagnostics.wikiSources?.length > 0 && (
                  <div className={styles.diagSection}>
                    <span className={styles.diagLabel}>
                      Wiki Sources ({diagnostics.wikiSources.length}):
                    </span>
                    <div className={styles.wikiSources}>
                      {diagnostics.wikiSources.map((source, i) => (
                        <div key={i} className={styles.wikiSource}>
                          <Badge variant="info" size="sm">
                            {typeof source === 'string'
                              ? source.replace('Cached: ', '')
                              : source.title || source.name || `Source ${i + 1}`}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Warnings */}
                {diagnostics.warnings?.length > 0 && (
                  <div className={styles.diagSection}>
                    <span className={styles.diagLabel}>Warnings:</span>
                    <div className={styles.warnings}>
                      {diagnostics.warnings.map((warn, i) => (
                        <div key={i} className={styles.warningItem}>
                          <Badge variant="warning" size="sm">⚠</Badge>
                          <span>{warn}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>
          )}
        </Tabs>

        {/* Teach AI - Feedback Panel */}
        {onFeedback && (
          <FeedbackPanel
            onSubmit={onFeedback}
            isSubmitting={feedbackState.isSubmitting}
            hasSubmitted={feedbackState.hasSubmitted}
          />
        )}
      </CardContent>
    </Card>
  );
}

function QualityBadge({ score }) {
  const variant = score >= 80 ? 'success' : score >= 60 ? 'warning' : 'error';
  return (
    <Badge variant={variant}>
      Quality: {score}%
    </Badge>
  );
}
