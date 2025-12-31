'use client';

import { useState, useEffect } from 'react';
import styles from './GeneratorForm.module.css';
import { Button, Input, Textarea, Select, Card, CardHeader, CardTitle, CardContent } from '../ui';

const INTENT_OPTIONS = [
  { value: 'skill', label: 'Skill' },
  { value: 'mob', label: 'Mob' },
  { value: 'item', label: 'Item' },
];

/**
 * Generator input form
 */
export function GeneratorForm({
  formData = {},
  onSubmit,
  isLoading = false,
  templates = [],
  onTemplateSelect,
}) {
  const [data, setData] = useState({
    skill_name: '',
    mechanic_input: '',
    conditions_input: '',
    effect_input: '',
    damage_input: '',
    cooldown: '5',
    range: '10',
    mob_name: '',
    mob_type: 'ZOMBIE',
    mob_health: '100',
    mob_damage: '10',
    mob_options: '',
    use_rag: true,
    intent: 'skill',
  });

  // Sync with external formData (for templates/history restore)
  useEffect(() => {
    if (formData && Object.keys(formData).length > 0) {
      setData((prev) => ({ ...prev, ...formData }));
    }
  }, [formData]);

  const handleChange = (field) => (e) => {
    const value = e.target?.type === 'checkbox' ? e.target.checked : e.target?.value ?? e;
    setData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit?.(data);
  };

  const handleTemplateClick = (template) => {
    setData((prev) => ({ ...prev, ...template.data }));
    onTemplateSelect?.(template.data);
  };

  const isMobMode = data.intent === 'mob';

  return (
    <Card variant="glass" className={styles.formCard}>
      <CardHeader>
        <CardTitle>Create MythicMobs Configuration</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className={styles.form}>
          {/* Quick Templates */}
          {templates.length > 0 && (
            <div className={styles.templates}>
              <span className={styles.templatesLabel}>Quick Start:</span>
              <div className={styles.templateButtons}>
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={styles.templateBtn}
                    onClick={() => handleTemplateClick(t)}
                    title={t.description}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Intent Type */}
          <Select
            label="Generation Type"
            value={data.intent}
            onChange={handleChange('intent')}
            options={INTENT_OPTIONS}
          />

          {/* Skill Name */}
          <Input
            label="Skill Name"
            value={data.skill_name}
            onChange={handleChange('skill_name')}
            placeholder="e.g., Fireball, IceStorm, ShadowStrike"
          />

          {/* Mechanic Description */}
          <Textarea
            label="Mechanic Description"
            value={data.mechanic_input}
            onChange={handleChange('mechanic_input')}
            placeholder="Describe what this skill should do... (e.g., 'Fire a projectile that explodes on impact')"
            rows={3}
          />

          {/* Conditions */}
          <Textarea
            label="Conditions (Optional)"
            value={data.conditions_input}
            onChange={handleChange('conditions_input')}
            placeholder="When should this skill trigger? (e.g., 'Only when target is within 10 blocks')"
            rows={2}
          />

          {/* Effects */}
          <Textarea
            label="Visual Effects (Optional)"
            value={data.effect_input}
            onChange={handleChange('effect_input')}
            placeholder="Particles, sounds, animations... (e.g., 'Fire particles, explosion sound')"
            rows={2}
          />

          {/* Damage */}
          <Input
            label="Damage (Optional)"
            value={data.damage_input}
            onChange={handleChange('damage_input')}
            placeholder="e.g., '10 damage' or '5% of max health'"
          />

          {/* Cooldown & Range */}
          <div className={styles.row}>
            <Input
              label="Cooldown (seconds)"
              type="number"
              value={data.cooldown}
              onChange={handleChange('cooldown')}
              min="0"
            />
            <Input
              label="Range (blocks)"
              type="number"
              value={data.range}
              onChange={handleChange('range')}
              min="0"
            />
          </div>

          {/* Mob Options (when intent is mob) */}
          {isMobMode && (
            <div className={styles.mobSection}>
              <h4 className={styles.sectionTitle}>Mob Configuration</h4>
              <Input
                label="Mob Name"
                value={data.mob_name}
                onChange={handleChange('mob_name')}
                placeholder="e.g., FireDragon, IceGolem"
              />
              <div className={styles.row}>
                <Input
                  label="Mob Type"
                  value={data.mob_type}
                  onChange={handleChange('mob_type')}
                  placeholder="ZOMBIE, SKELETON, etc."
                />
                <Input
                  label="Health"
                  type="number"
                  value={data.mob_health}
                  onChange={handleChange('mob_health')}
                  min="1"
                />
                <Input
                  label="Damage"
                  type="number"
                  value={data.mob_damage}
                  onChange={handleChange('mob_damage')}
                  min="0"
                />
              </div>
              <Textarea
                label="Additional Options"
                value={data.mob_options}
                onChange={handleChange('mob_options')}
                placeholder="Additional mob options in YAML format..."
                rows={3}
              />
            </div>
          )}

          {/* RAG Toggle */}
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={data.use_rag}
              onChange={handleChange('use_rag')}
            />
            <span className={styles.checkboxLabel}>
              Use Wiki Knowledge (RAG)
            </span>
            <span className={styles.checkboxHint}>
              Enhance with MythicMobs documentation
            </span>
          </label>

          {/* Submit */}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isLoading}
            fullWidth
          >
            {isLoading ? 'Generating...' : 'Generate Configuration'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
