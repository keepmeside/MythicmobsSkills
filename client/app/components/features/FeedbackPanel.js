'use client';

import { useState } from 'react';
import styles from './FeedbackPanel.module.css';
import { Button, Badge } from '../ui';

/**
 * Feedback panel for teaching AI - users can rate and provide feedback on generated YAML
 */
export function FeedbackPanel({
  onSubmit,
  isSubmitting = false,
  hasSubmitted = false,
}) {
  const [score, setScore] = useState(0);
  const [feedbackText, setFeedbackText] = useState('');
  const [expanded, setExpanded] = useState(false);

  const handleSubmit = () => {
    if (score === 0) return;
    onSubmit({ score, feedbackText });
  };

  const handleReset = () => {
    setScore(0);
    setFeedbackText('');
    setExpanded(false);
  };

  // Success state after submitting
  if (hasSubmitted) {
    return (
      <div className={styles.panel}>
        <div className={styles.successState}>
          <svg className={styles.successIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M22 11.08V12a10 10 0 11-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          <span className={styles.successText}>Thanks for your feedback!</span>
          <span className={styles.successSubtext}>Your input helps improve future generations.</span>
        </div>
      </div>
    );
  }

  // Collapsed state - just show rating stars
  if (!expanded) {
    return (
      <div className={styles.panel}>
        <div className={styles.header}>
          <div className={styles.headerContent}>
            <svg className={styles.teachIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
            <span className={styles.title}>Rate this output</span>
          </div>
          <StarRating value={score} onChange={(val) => {
            setScore(val);
            if (val > 0) setExpanded(true);
          }} />
        </div>
      </div>
    );
  }

  // Expanded state - show full feedback form
  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <div className={styles.headerContent}>
          <svg className={styles.teachIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M12 2L2 7l10 5 10-5-10-5z" />
            <path d="M2 17l10 5 10-5" />
            <path d="M2 12l10 5 10-5" />
          </svg>
          <span className={styles.title}>Teach AI</span>
        </div>
        <button className={styles.closeBtn} onClick={handleReset} aria-label="Close">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className={styles.content}>
        <div className={styles.ratingSection}>
          <span className={styles.ratingLabel}>Your rating:</span>
          <StarRating value={score} onChange={setScore} />
          <RatingLabel score={score} />
        </div>

        <div className={styles.feedbackSection}>
          <label className={styles.feedbackLabel}>
            What could be improved? <span className={styles.optional}>(optional)</span>
          </label>
          <textarea
            className={styles.feedbackInput}
            placeholder="e.g., The damage values are too high, missing cooldown mechanic..."
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            rows={3}
            maxLength={2000}
          />
          <span className={styles.charCount}>{feedbackText.length}/2000</span>
        </div>

        <div className={styles.actions}>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleReset}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            variant="accent"
            size="sm"
            onClick={handleSubmit}
            disabled={score === 0 || isSubmitting}
          >
            {isSubmitting ? 'Submitting...' : 'Submit Feedback'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function StarRating({ value, onChange }) {
  const [hovered, setHovered] = useState(0);

  return (
    <div className={styles.starRating}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          className={`${styles.star} ${star <= (hovered || value) ? styles.starFilled : ''}`}
          onMouseEnter={() => setHovered(star)}
          onMouseLeave={() => setHovered(0)}
          onClick={() => onChange(star)}
          aria-label={`Rate ${star} stars`}
        >
          <svg viewBox="0 0 24 24" fill={star <= (hovered || value) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
        </button>
      ))}
    </div>
  );
}

function RatingLabel({ score }) {
  const labels = {
    1: { text: 'Poor', variant: 'error' },
    2: { text: 'Below Average', variant: 'warning' },
    3: { text: 'Average', variant: 'default' },
    4: { text: 'Good', variant: 'success' },
    5: { text: 'Excellent', variant: 'success' },
  };

  if (!score || !labels[score]) return null;

  return (
    <Badge variant={labels[score].variant} size="sm">
      {labels[score].text}
    </Badge>
  );
}
