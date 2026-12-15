import React, { useState } from 'react';
import { View } from 'react-native';
import { normalizeSupabaseError } from '../lib/errors';
import { actions, useUI } from '../store';
import { colors, space } from '../theme';
import { Button, Card, Sheet, T } from './ui';

export function MigrationSheet() {
  const { migrationPrompt } = useUI();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!migrationPrompt) return null;

  const { summary } = migrationPrompt;
  const details: string[] = [];
  if (summary.tasks > 0) details.push(`${summary.tasks} TASKS`);
  if (summary.habits > 0) details.push(`${summary.habits} HABITS`);
  if (summary.waterLogs > 0) details.push(`${summary.waterLogs} WATER LOGS`);
  if (summary.workoutSets > 0) details.push(`${summary.workoutSets} FITNESS ENTRIES`);
  if (summary.transactions > 0) details.push(`${summary.transactions} EXPENSES`);
  if (summary.books > 0) details.push(`${summary.books} BOOKS`);
  if (summary.sleepNights > 0) details.push(`${summary.sleepNights} SLEEP NIGHTS`);
  if (summary.hasProfileName && details.length === 0) details.push('LOCAL PROFILE SETTINGS');

  const handleImport = async () => {
    setBusy(true);
    setError(null);
    try {
      await actions.runLocalMigration();
    } catch (err) {
      setError(normalizeSupabaseError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSkip = async () => {
    setBusy(true);
    setError(null);
    try {
      await actions.skipLocalMigration();
    } catch (err) {
      setError(normalizeSupabaseError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={Boolean(migrationPrompt)} onClose={() => { if (!busy) void handleSkip(); }} title="LOCAL DATA DETECTED">
      <Card style={{ gap: space.sm }}>
        <T v="micro" color={colors.aura}>DEVICE RECORDS FOUND</T>
        <T v="body">
          EXISTING OFFLINE DATA WAS FOUND ON THIS DEVICE. IMPORT AND MERGE IT INTO YOUR CLOUD ACCOUNT, OR CONTINUE WITH YOUR CLOUD DATA.
        </T>
        {details.length > 0 ? (
          <T v="caption" color={colors.muted}>{details.join(' • ')}</T>
        ) : null}
      </Card>

      {error ? <T v="caption" color={colors.rose}>{error}</T> : null}

      <View style={{ gap: space.sm }}>
        <Button label={busy ? 'IMPORTING...' : 'IMPORT & MERGE LOCAL DATA'} onPress={() => { void handleImport(); }} disabled={busy} />
        <Button label="SKIP (KEEP CLOUD DATA)" variant="secondary" onPress={() => { void handleSkip(); }} disabled={busy} />
      </View>
    </Sheet>
  );
}
