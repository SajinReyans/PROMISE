import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { dayKey, mondayDayIndex, shiftDateKey, weekKey } from '../lib/dates';
import { colors, fonts, space } from '../theme';
import { WorkoutSet } from '../types/app';
import { Card, EmptyState, ProgressBar, Segmented, Stat, T } from './ui';

type DateRangeKey = '7D' | '30D' | '90D' | 'ALL';
const RANGES: readonly DateRangeKey[] = ['7D', '30D', '90D', 'ALL'];
const WEEKDAY_SHORT = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

export interface FitnessAnalyticsSummary {
  totalWorkouts: number;
  totalSets: number;
  totalVolumeKg: number;
  consistencyPct: number;
  weekdayCounts: number[]; // length 7 (Mon..Sun)
  weeklyBuckets: { label: string; workouts: number; sets: number }[];
  exerciseStats: { name: string; sessions: number; sets: number; maxWeightKg: number }[];
  progressionByExercise: Record<string, { date: string; maxWeightKg: number; totalReps: number; bestReps: number }[]>;
}

export function computeFitnessAnalytics(
  allSets: WorkoutSet[],
  range: DateRangeKey,
  weekGoal: number,
  today = dayKey(),
): FitnessAnalyticsSummary {
  const minDate =
    range === '7D'
      ? shiftDateKey(today, -6)
      : range === '30D'
        ? shiftDateKey(today, -29)
        : range === '90D'
          ? shiftDateKey(today, -89)
          : '';

  const filtered = minDate ? allSets.filter((s) => s.date >= minDate) : [...allSets];

  const distinctDates = new Set(filtered.map((s) => s.date));
  const totalWorkouts = distinctDates.size;
  const totalSets = filtered.length;
  const totalVolumeKg = Math.round(filtered.reduce((sum, s) => sum + s.loadKg * s.reps, 0));

  // Weekday frequency (distinct training dates falling on each weekday Mon..Sun)
  const weekdayDateSets = Array.from({ length: 7 }, () => new Set<string>());
  for (const d of distinctDates) {
    weekdayDateSets[mondayDayIndex(d)].add(d);
  }
  const weekdayCounts = weekdayDateSets.map((set) => set.size);

  // Weekly consistency & weekly buckets (up to last 8 weeks)
  const weekBucketsMap = new Map<string, { dates: Set<string>; sets: number }>();
  for (const s of filtered) {
    const wk = weekKey(s.date);
    const bucket = weekBucketsMap.get(wk) ?? { dates: new Set<string>(), sets: 0 };
    bucket.dates.add(s.date);
    bucket.sets += 1;
    weekBucketsMap.set(wk, bucket);
  }

  const sortedWeeks = Array.from(weekBucketsMap.keys()).sort();
  const recentWeeks = sortedWeeks.slice(-8);
  const weeklyBuckets = recentWeeks.map((wk) => ({
    label: wk.slice(5),
    workouts: weekBucketsMap.get(wk)!.dates.size,
    sets: weekBucketsMap.get(wk)!.sets,
  }));

  const targetDaysInWindow =
    weekGoal <= 0
      ? 0
      : range === '7D'
        ? weekGoal
        : range === '30D'
          ? Math.max(1, Math.round((30 / 7) * weekGoal))
          : range === '90D'
            ? Math.max(1, Math.round((90 / 7) * weekGoal))
            : Math.max(1, Math.max(1, sortedWeeks.length) * weekGoal);
  const consistencyPct =
    targetDaysInWindow > 0 ? Math.min(100, Math.round((totalWorkouts / targetDaysInWindow) * 100)) : 0;

  // Exercise frequency & sets completed + weight/rep progression
  const exMap = new Map<
    string,
    {
      dates: Set<string>;
      sets: number;
      maxWeightKg: number;
      byDate: Map<string, { maxWeightKg: number; totalReps: number; bestReps: number }>;
    }
  >();

  for (const s of filtered) {
    const entry = exMap.get(s.exercise) ?? {
      dates: new Set<string>(),
      sets: 0,
      maxWeightKg: 0,
      byDate: new Map(),
    };
    entry.dates.add(s.date);
    entry.sets += 1;
    if (s.loadKg > entry.maxWeightKg) entry.maxWeightKg = s.loadKg;

    const dayRec = entry.byDate.get(s.date) ?? { maxWeightKg: 0, totalReps: 0, bestReps: 0 };
    if (s.loadKg > dayRec.maxWeightKg) dayRec.maxWeightKg = s.loadKg;
    if (s.reps > dayRec.bestReps) dayRec.bestReps = s.reps;
    dayRec.totalReps += s.reps;
    entry.byDate.set(s.date, dayRec);
    exMap.set(s.exercise, entry);
  }

  const exerciseStats = Array.from(exMap.entries())
    .map(([name, info]) => ({
      name,
      sessions: info.dates.size,
      sets: info.sets,
      maxWeightKg: info.maxWeightKg,
    }))
    .sort((a, b) => b.sets - a.sets);

  const progressionByExercise: FitnessAnalyticsSummary['progressionByExercise'] = {};
  for (const [name, info] of exMap.entries()) {
    progressionByExercise[name] = Array.from(info.byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([date, rec]) => ({ date, ...rec }));
  }

  return {
    totalWorkouts,
    totalSets,
    totalVolumeKg,
    consistencyPct,
    weekdayCounts,
    weeklyBuckets,
    exerciseStats,
    progressionByExercise,
  };
}

interface FitnessProgressChartsProps {
  allSets: WorkoutSet[];
  weekGoal: number;
}

const BAR_H = 140;

export function FitnessProgressCharts({ allSets, weekGoal }: FitnessProgressChartsProps) {
  const [range, setRange] = useState<DateRangeKey>('30D');
  const [chartW, setChartW] = useState(0);
  const analytics = useMemo(() => computeFitnessAnalytics(allSets, range, weekGoal), [allSets, range, weekGoal]);

  const exerciseNames = useMemo(() => analytics.exerciseStats.map((e) => e.name), [analytics.exerciseStats]);
  const [selectedExercise, setSelectedExercise] = useState<string>('');
  const activeExercise = exerciseNames.includes(selectedExercise) ? selectedExercise : exerciseNames[0] ?? '';
  const progression = activeExercise ? analytics.progressionByExercise[activeExercise] ?? [] : [];

  const onLayout = (e: LayoutChangeEvent) => setChartW(e.nativeEvent.layout.width);

  const maxWeekWorkouts = Math.max(1, weekGoal, ...analytics.weeklyBuckets.map((b) => b.workouts));
  const maxWeekdayCount = Math.max(1, ...analytics.weekdayCounts);
  const maxExSets = Math.max(1, ...analytics.exerciseStats.map((e) => e.sets));

  return (
    <View style={{ gap: space.md }}>
      <Segmented options={RANGES} value={range} onChange={setRange} />

      {analytics.totalSets === 0 ? (
        <EmptyState title="NO WORKOUT DATA IN RANGE" hint="LOG SETS TO GENERATE REAL WORKOUT FREQUENCY AND PROGRESSION GRAPHS." />
      ) : (
        <>
          {/* Summary KPI Row */}
          <Card style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
              <View style={{ minWidth: '42%', flex: 1 }}>
                <Stat label="WORKOUTS" value={analytics.totalWorkouts} unit="DAYS" color={colors.rose} />
              </View>
              <View style={{ minWidth: '42%', flex: 1 }}>
                <Stat label="COMPLETED SETS" value={analytics.totalSets} unit="SETS" />
              </View>
              <View style={{ minWidth: '42%', flex: 1 }}>
                <Stat label="VOLUME LIFTED" value={analytics.totalVolumeKg.toLocaleString()} unit="KG" color={colors.aura} />
              </View>
              <View style={{ minWidth: '42%', flex: 1 }}>
                <Stat
                  label="CONSISTENCY"
                  value={weekGoal > 0 ? `${analytics.consistencyPct}%` : '-'}
                  unit={weekGoal > 0 ? 'OF GOAL' : 'NO SPLIT'}
                />
              </View>
            </View>
            {weekGoal > 0 ? <ProgressBar value={analytics.consistencyPct / 100} /> : null}
          </Card>

          {/* Weekly Workout Frequency Bar Chart */}
          <Card style={{ gap: space.sm }}>
            <T v="micro" color={colors.muted}>WORKOUT FREQUENCY BY WEEK (SESSIONS)</T>
            <View onLayout={onLayout}>
              {chartW > 0 && analytics.weeklyBuckets.length > 0 ? (
                <Svg width={chartW} height={BAR_H}>
                  {analytics.weeklyBuckets.map((b, i) => {
                    const slot = chartW / analytics.weeklyBuckets.length;
                    const barW = Math.min(38, Math.max(10, slot * 0.55));
                    const cx = slot * i + slot / 2;
                    const plotH = BAR_H - 36;
                    const barH = (b.workouts / maxWeekWorkouts) * plotH;
                    const y = 16 + (plotH - barH);
                    return (
                      <React.Fragment key={b.label}>
                        <Rect x={cx - barW / 2} y={y} width={barW} height={Math.max(2, barH)} fill={weekGoal > 0 && b.workouts >= weekGoal ? colors.rose : colors.magenta} />
                        <SvgText x={cx} y={y - 4} fontSize={11} fill={colors.silver} textAnchor="middle" fontFamily={fonts.display}>
                          {b.workouts}
                        </SvgText>
                        <SvgText x={cx} y={BAR_H - 4} fontSize={10} fill={colors.muted} textAnchor="middle" fontFamily={fonts.display}>
                          {b.label}
                        </SvgText>
                      </React.Fragment>
                    );
                  })}
                </Svg>
              ) : null}
            </View>
          </Card>

          {/* Day-of-Week Distribution */}
          <Card style={{ gap: space.sm }}>
            <T v="micro" color={colors.muted}>TRAINING FREQUENCY BY WEEKDAY</T>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.xs, height: 90 }}>
              {WEEKDAY_SHORT.map((lbl, idx) => {
                const count = analytics.weekdayCounts[idx];
                const barPct = Math.max(6, Math.round((count / maxWeekdayCount) * 60));
                return (
                  <View key={lbl} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                    <T v="micro" color={count > 0 ? colors.aura : colors.muted}>{count}</T>
                    <View
                      style={{
                        width: '100%',
                        height: count > 0 ? barPct : 4,
                        backgroundColor: count > 0 ? colors.rose : colors.hairline,
                      }}
                    />
                    <T v="micro" color={colors.muted}>{lbl}</T>
                  </View>
                );
              })}
            </View>
          </Card>

          {/* Exercise Training Frequency & Sets Completed */}
          <Card style={{ gap: space.md }}>
            <T v="micro" color={colors.muted}>EXERCISE FREQUENCY & COMPLETED SETS</T>
            <View style={{ gap: space.sm }}>
              {analytics.exerciseStats.slice(0, 8).map((ex) => (
                <View key={ex.name} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <T v="body">{ex.name}</T>
                    <T v="caption" color={colors.aura}>{`${ex.sets} SETS • ${ex.sessions}D • MAX ${ex.maxWeightKg} KG`}</T>
                  </View>
                  <ProgressBar value={ex.sets / maxExSets} color={colors.magenta} height={5} />
                </View>
              ))}
            </View>
          </Card>

          {/* Weight & Repetition Progression for Selected Exercise */}
          {exerciseNames.length > 0 ? (
            <Card style={{ gap: space.md }}>
              <T v="micro" color={colors.muted}>INDIVIDUAL EXERCISE PROGRESSION (WEIGHT & REPS)</T>
              <Segmented options={exerciseNames} value={activeExercise} onChange={setSelectedExercise} />

              {progression.length > 0 && chartW > 0 ? (
                <>
                  <T v="micro" color={colors.aura}>MAX WEIGHT PROGRESSION (KG)</T>
                  {(() => {
                    const maxW = Math.max(1, ...progression.map((p) => p.maxWeightKg));
                    const minW = Math.min(...progression.map((p) => p.maxWeightKg));
                    const spanW = Math.max(1, maxW - minW);
                    const h = 130;
                    const padX = 18;
                    const plotW = Math.max(1, chartW - padX * 2);
                    const plotH = h - 40;
                    const pts = progression.map((p, idx) => {
                      const x = progression.length === 1 ? chartW / 2 : padX + (idx / (progression.length - 1)) * plotW;
                      const y = 18 + (1 - (p.maxWeightKg - minW) / spanW) * plotH;
                      return { x, y, ...p };
                    });
                    const polylinePoints = pts.map((pt) => `${pt.x},${pt.y}`).join(' ');
                    return (
                      <Svg width={chartW} height={h}>
                        <Line x1={0} x2={chartW} y1={18 + plotH} y2={18 + plotH} stroke={colors.hairline} strokeWidth={1} />
                        {pts.length > 1 ? (
                          <Polyline points={polylinePoints} fill="none" stroke={colors.rose} strokeWidth={2} />
                        ) : null}
                        {pts.map((pt) => (
                          <React.Fragment key={pt.date}>
                            <Circle cx={pt.x} cy={pt.y} r={4} fill={colors.aura} />
                            <SvgText x={pt.x} y={pt.y - 7} fontSize={10} fill={colors.silver} textAnchor="middle" fontFamily={fonts.display}>
                              {pt.maxWeightKg}
                            </SvgText>
                            <SvgText x={pt.x} y={h - 4} fontSize={9} fill={colors.muted} textAnchor="middle" fontFamily={fonts.display}>
                              {pt.date.slice(5)}
                            </SvgText>
                          </React.Fragment>
                        ))}
                      </Svg>
                    );
                  })()}

                  <T v="micro" color={colors.muted}>REPETITION PROGRESSION (TOTAL / BEST REPS PER SESSION)</T>
                  <View style={{ gap: space.xs }}>
                    {(() => {
                      const maxReps = Math.max(1, ...progression.map((p) => p.totalReps));
                      return progression.map((p) => (
                        <View key={`rep-${p.date}`} style={{ gap: 2 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <T v="micro" color={colors.muted}>{p.date}</T>
                            <T v="caption" color={colors.silver}>{`${p.totalReps} TOTAL REPS (TOP ${p.bestReps})`}</T>
                          </View>
                          <ProgressBar value={p.totalReps / maxReps} color={colors.rose} height={4} />
                        </View>
                      ));
                    })()}
                  </View>
                </>
              ) : null}
            </Card>
          ) : null}
        </>
      )}
    </View>
  );
}
