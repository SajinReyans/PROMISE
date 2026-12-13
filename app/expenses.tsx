import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, EmptyState, Field, ProgressBar, Screen, SectionHeader, Sheet, T } from '../src/components/ui';
import { actions, useStore } from '../src/store';
import { colors, hit, space } from '../src/theme';

export default function ExpensesScreen() {
  const s = useStore();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const e = s.expenses;
  const money = (n: number) => `${s.user.currency}${n.toLocaleString()}`;
  const ratio = e.monthBudget > 0 ? e.monthSpent / e.monthBudget : 0;
  const remaining = e.monthBudget - e.monthSpent;
  const record = () => actions.openQuickLog('expense');
  const hasBudget = e.monthBudget > 0;
  const openBudget = () => { setDraft(hasBudget ? String(e.monthBudget) : ''); setEditing(true); };
  const saveBudget = () => {
    const n = Number(draft.replace(/,/g, ''));
    if (!Number.isFinite(n) || n < 0) return;
    actions.setBudget(n);
    setEditing(false);
  };
  const barColor = (r: number) => (r > 0.85 ? colors.statusAmber : colors.rose);

  return (
    <Screen title="EXPENSE RECONCILIATION" back>
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="micro" color={colors.muted}>{hasBudget ? 'MONTHLY DISCRETIONARY BUDGET' : 'SPENT THIS MONTH'}</T>
          {hasBudget ? <T v="micro" color={colors.aura}>{`${Math.round(ratio * 100)}% CONSUMED`}</T> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.md, flexWrap: 'wrap' }}>
          <T v="hero">{money(e.monthSpent)}</T>
          {hasBudget ? <T v="bodyLg" color={colors.muted}>{`/ ${money(e.monthBudget)}`}</T> : null}
        </View>
        {hasBudget ? <ProgressBar value={ratio} height={8} color={barColor(ratio)} /> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md }}>
          {hasBudget ? (
            <T v="caption" color={colors.muted}>{remaining >= 0 ? `${money(remaining)} REMAINING` : `${money(-remaining)} OVER BUDGET`}</T>
          ) : (
            <T v="caption" color={colors.muted}>NO BUDGET SET</T>
          )}
          <T v="caption" color={colors.muted}>{`${money(e.todaySpent)} TODAY`}</T>
        </View>
        {hasBudget ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Edit budget" onPress={openBudget} style={({ pressed }) => [{ minHeight: hit, justifyContent: 'center', alignSelf: 'flex-start' }, pressed && { opacity: 0.6 }]}>
            <T v="micro" color={colors.rose}>EDIT BUDGET</T>
          </Pressable>
        ) : (
          <Button label="SET BUDGET" variant="secondary" onPress={openBudget} />
        )}
      </Card>

      <View>
        <SectionHeader label="CATEGORY STRATIFICATION" action={{ label: '+ RECORD EXPENSE', onPress: record }} />
        <View style={{ gap: space.sm }}>
          {e.categories.length === 0 ? (
            <EmptyState title="NO CATEGORIES" hint="Record an expense to start tracking." action={{ label: '+ RECORD EXPENSE', onPress: record }} />
          ) : (
            e.categories.map((c) => (
              <Card key={c.name} style={{ gap: space.sm, padding: space.lg }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
                  <View style={{ flex: 1 }}>
                    <T v="body">{c.name}</T>
                  </View>
                  <T v="caption" color={colors.muted}>{c.budget > 0 ? `${money(c.spent)} / ${money(c.budget)}` : money(c.spent)}</T>
                </View>
                {c.budget > 0 ? <ProgressBar value={c.spent / c.budget} color={barColor(c.spent / c.budget)} /> : null}
              </Card>
            ))
          )}
        </View>
      </View>

      <View>
        <SectionHeader label="RECENT TRANSACTIONS" />
        <View style={{ gap: space.sm }}>
          {e.transactions.length === 0 ? (
            <EmptyState title="NO TRANSACTIONS YET" hint="Recorded expenses appear here." action={{ label: '+ RECORD EXPENSE', onPress: record }} />
          ) : (
            <>
              {e.transactions.map((tx) => (
                <Card key={tx.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md, padding: space.lg }}>
                  <View style={{ flex: 1 }}>
                    <T v="body">{tx.desc}</T>
                    <T v="micro" color={colors.muted}>{`${tx.category} • ${tx.time}`}</T>
                  </View>
                  <T v="title" color={colors.aura}>{money(tx.amount)}</T>
                </Card>
              ))}
              <Button label="+ RECORD EXPENSE" onPress={record} />
            </>
          )}
        </View>
      </View>
      <Sheet visible={editing} onClose={() => setEditing(false)} title={hasBudget ? 'EDIT BUDGET' : 'SET BUDGET'}>
        <Field label={`MONTHLY BUDGET (${s.user.currency})`} value={draft} onChangeText={setDraft} keyboardType="numeric" autoFocus returnKeyType="done" onSubmitEditing={saveBudget} />
        <Button label="SAVE" onPress={saveBudget} disabled={!draft.trim() || !Number.isFinite(Number(draft.replace(/,/g, '')))} />
      </Sheet>
    </Screen>
  );
}
