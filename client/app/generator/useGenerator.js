/** @typedef {import('../../lib/types').GenerationPayload} GenerationPayload */
/** @typedef {import('../../lib/types').GenerationResult} GenerationResult */
/** @typedef {import('../../lib/types').Diagnostics} Diagnostics */
/** @typedef {import('../../lib/types').Assumption} Assumption */
/** @typedef {import('../../lib/types').HistoryItem} HistoryItem */

'use client';

import { useEffect, useState } from 'react';
import { getDictionary, generateMythic, reviewMythic } from '../../lib/api/mythic';
import { useJobProgress } from '../../lib/hooks/useJobProgress';

/**
 * Generator feature hook: holds all state & logic for the main generator page.
 *
 * @returns {{
 *  outputs: GenerationResult['outputs']|null,
 *  diagnostics: Diagnostics|null,
 *  assumptions: Assumption[],
 *  dictionary: any,
 *  history: HistoryItem[],
 *  isLoading: boolean,
 *  error: string,
 *  formData: Partial<GenerationPayload>,
 *  currentJobId: string|null,
 *  jobInfo: { percent: number, step: string, state: string, result: any, error: string|null },
 *  handleGenerate: (payload: GenerationPayload) => Promise<void>,
 *  handleTemplateSelect: (data: Partial<GenerationPayload>) => void,
 *  handleHistoryRestore: (item: HistoryItem) => void,
 *  handleAssumptionLock: (idx: number) => void,
 *  handleAssumptionValue: (idx: number, val: string) => void
 * }}
 */
export function useGenerator() {
  const [outputs, setOutputs] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const [assumptions, setAssumptions] = useState([]);
  const [dictionary, setDictionary] = useState(null);
  const [history, setHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Async job handling
  const [currentJobId, setCurrentJobId] = useState(null);
  const [lastInputs, setLastInputs] = useState(null);
  const jobInfo = useJobProgress(currentJobId);

  // Form data for InputPanel / TemplateSelector
  const [formData, setFormData] = useState({});

  // Feedback state for teach AI
  const [feedbackState, setFeedbackState] = useState({
    isSubmitting: false,
    hasSubmitted: false,
  });

  // Fetch dictionary once
  useEffect(() => {
    (async () => {
      try {
        const { ok, data } = await getDictionary();
        if (ok && data && !data.error) {
          setDictionary(data);
        }
      } catch (e) {
        console.warn('Dictionary fetch failed', e);
      }
    })();
  }, []);

  // Check for staged restore from /history page on first load
  useEffect(() => {
    try {
      const staged = localStorage.getItem('mythic_restore');
      if (staged) {
        const item = JSON.parse(staged);
        if (item && item.inputs) {
          setFormData({ ...(item.inputs || {}), _ts: Date.now() });
          setOutputs(item.outputs || null);
          setDiagnostics(item.diagnostics || null);
          setAssumptions(item.assumptions || []);
        }
        localStorage.removeItem('mythic_restore');
      }
    } catch (e) {
      console.error('Failed to apply staged restore', e);
    }
  }, []);

  // Apply result (shared between sync + async)
  const applyGenerationResult = (data, finalFormData) => {
    setOutputs(data.outputs);

    const newAssumptions = (data.assumptions || []).map((newA) => {
      const existing = assumptions.find((oldA) => oldA.label === newA.label);
      if (existing && existing.locked) {
        return { ...newA, value: existing.value, locked: true };
      }
      return newA;
    });
    setAssumptions(newAssumptions);

    const newDiagnostics = {
      intent: data.intent,
      models: data.models,
      wikiSources: data.wikiSources,
      warnings: data.warnings,
      evaluation: data.outputs?.evaluation,
      fixReport: data.outputs?.fixReport,
      debug_info: data.debug_info, // Include debug_info so DiagnosticsPanel can access mcp_context
    };
    setDiagnostics(newDiagnostics);

    const historyItem = {
      timestamp: Date.now(),
      inputs: finalFormData,
      outputs: data.outputs,
      diagnostics: newDiagnostics,
      assumptions: newAssumptions,
    };

    setHistory((prev) => {
      const newHistory = [...prev, historyItem];
      try {
        localStorage.setItem('mythic_history', JSON.stringify(newHistory));
      } catch (e) {
        // ignore
      }
      return newHistory;
    });
  };

  // Watch async job progress
  useEffect(() => {
    if (!currentJobId) return;
    if (jobInfo.state === 'completed' && jobInfo.result) {
      try {
        applyGenerationResult(jobInfo.result, lastInputs || {});
      } catch (e) {
        console.error(e);
        setError(e.message);
      } finally {
        setIsLoading(false);
        setCurrentJobId(null);
      }
    } else if (jobInfo.state === 'failed' && jobInfo.error) {
      setError(jobInfo.error);
      setIsLoading(false);
      setCurrentJobId(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentJobId, jobInfo.state, jobInfo.result, jobInfo.error, lastInputs]);

  // Handlers
  const handleTemplateSelect = (templateData) => {
    setFormData({ ...templateData, _ts: Date.now() });
  };

  const handleHistoryRestore = (historyItem) => {
    if (confirm('Restore this version? current inputs will be overwritten.')) {
      setFormData({ ...historyItem.inputs, _ts: Date.now() });
      setOutputs(historyItem.outputs);
      setDiagnostics(historyItem.diagnostics);
      setAssumptions(historyItem.assumptions || []);
    }
  };

  const handleAssumptionLock = (idx) => {
    setAssumptions((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], locked: !next[idx].locked };
      return next;
    });
  };

  const handleAssumptionValue = (idx, val) => {
    setAssumptions((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], value: val };
      return next;
    });
  };

  const handleGenerate = async (finalFormData) => {
    setIsLoading(true);
    setError('');
    setOutputs(null);
    setDiagnostics(null);
    setFeedbackState({ isSubmitting: false, hasSubmitted: false });

    try {
      // Strip client-only / metadata fields (e.g. _ts from history)
      const payload = Object.fromEntries(
        Object.entries(finalFormData || {}).filter(
          ([key]) => !key.startsWith('_'),
        ),
      );
      setLastInputs(finalFormData);

      // Enforce locked assumptions
      assumptions.forEach((a) => {
        if (a.locked && a.code && payload[a.code] !== undefined) {
          payload[a.code] = a.value;
        }
      });

      const { ok, status, data } = await generateMythic(payload, {
        asyncPreferred: true,
      });

      if (status === 202 && data?.jobId) {
        setCurrentJobId(data.jobId);
        return;
      }

      if (!ok) {
        // Surface validation errors in a more helpful way
        if (data?.error === 'VALIDATION_ERROR' && Array.isArray(data.details)) {
          const detailMsg = data.details
            .map((d) => `${d.field}: ${d.message}`)
            .join(' | ');
          throw new Error(`Invalid input data: ${detailMsg}`);
        }

        throw new Error(
          data?.message ||
            data?.error ||
            `Failed to generate resources (status ${status})`,
        );
      }

      applyGenerationResult(data, finalFormData);
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      if (!currentJobId) {
        setIsLoading(false);
      }
    }
  };

  // Handle feedback submission for teach AI
  const handleFeedback = async ({ score, feedbackText }) => {
    if (!outputs || feedbackState.hasSubmitted) return;

    setFeedbackState((prev) => ({ ...prev, isSubmitting: true }));

    try {
      const skillYaml = outputs.skillYaml || '';
      const mobYaml = outputs.mobYaml || '';
      const allYaml = [skillYaml, mobYaml].filter(Boolean).join('\n---\n');

      await reviewMythic({
        skillName: lastInputs?.skillName || 'unnamed',
        userFeedback: feedbackText || '',
        query: lastInputs?.description || lastInputs?.prompt || '',
        generatedYaml: allYaml,
        score,
      });

      setFeedbackState({ isSubmitting: false, hasSubmitted: true });
    } catch (err) {
      console.error('Feedback submission failed:', err);
      setFeedbackState({ isSubmitting: false, hasSubmitted: false });
    }
  };

  return {
    // state
    outputs,
    diagnostics,
    assumptions,
    dictionary,
    history,
    isLoading,
    error,
    formData,
    currentJobId,
    jobInfo,
    feedbackState,
    // handlers
    handleGenerate,
    handleTemplateSelect,
    handleHistoryRestore,
    handleAssumptionLock,
    handleAssumptionValue,
    handleFeedback,
  };
}


