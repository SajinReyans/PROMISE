import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { TimePicker } from '../src/components/TimePicker';
import { Button, Card, EmptyState, Ring, Screen, SectionHeader, Sheet, T } from '../src/components/ui';
import { clock12, durationLabel, formatLocalDateShort, shiftDateKey } from '../src/lib/dates';
import { actions, dayKey, SleepNight, useStore } from '../src/store';
import { colors, fonts, hit, space } from '../src/theme';

const CHART_H = 180;
const TOP = 18;
const BOTTOM = 22;
const DEFAULT_BED_MINUTES = 23 * 60 + 15; // 11:15 PM
const DEFAULT_WAKE_MINUTES = 6 * 60 + 45; // 06:45 AM

export default function SleepScreen() {
  const s = useStore();
  const sl = s.sleep;
  const goal = s.user.sleepGoalHours;
  const hist = sl.history;
  const today = dayKey();

  const [w, setW] = useState(0);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(today);
  const [bedMinutes, setBedMinutes] = useState(DEFAULT_BED_MINUTES);
  const [wakeMinutes, setWakeMinutes] = useState(DEFAULT_WAKE_MINUTES);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const openNew = () => {
    setEditingId(null);
    setSelectedDate(today);
    setBedMinutes(DEFAULT_BED_MINUTES);
    setWakeMinutes(DEFAULT_WAKE_MINUTES);
    setConfirmDeleteOpen(false);
    setOpen(true);
  };

  const openEdit = (night: SleepNight) => {
    setEditingId(night.id ?? null);
    setSelectedDate(night.date ?? today);
    if (night.bedMinutes !== undefined && night.wakeMinutes !== undefined) {
      setBedMinutes(night.bedMinutes);
      setWakeMinutes(night.wakeMinutes);
    } else {
      const inferredBed = DEFAULT_BED_MINUTES;
      const inferredWake = (inferredBed + Math.round(night.hours * 60)) % 1440;
      setBedMinutes(inferredBed);
      setWakeMinutes(inferredWake);
    }
    setConfirmDeleteOpen(false);
    setOpen(true);
  };

  const durationHours = (((wakeMinutes - bedMinutes) % 1440) + 1440) % 1440 / 60;
  const validDuration = bedMinutes !== wakeMinutes && durationHours > 0 && durationHours < 24;

  const submit = () => {
    if (!validDuration) return;
    if (editingId) {
      actions.updateSleep({
        id: editingId,
        date: selectedDate,
        bedMinutes,
        wakeMinutes,
      });
    } else {
      actions.logSleepMinutes({
        date: selectedDate,
        bedMinutes,
        wakeMinutes,
      });
    }
    setOpen(false);
  };

  const handleDelete = () => {
    if (!editingId) return;
    actions.deleteSleep(editingId);
    setConfirmDeleteOpen(false);
    setOpen(false);
  };

  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  const maxH = Math.max(10, goal + 1, ...hist.map((n) => n.hours));
  const plotH = CHART_H - TOP - BOTTOM;
  const y = (h: number) => TOP + plotH * (1 - h / maxH);
  const slot = hist.length > 0 ? w / hist.length : 0;
  const barW = Math.min(48, Math.max(8, slot * 0.55));

  const best = hist.reduce((a, b) => (b.hours > a.hours ? b : a), hist[0]);
  const worst = hist.reduce((a, b) => (b.hours < a.hours ? b : a), hist[0]);
  const under = hist.filter((n) => n.hours < goal).length;
  const avg = hist.length ? hist.reduce((t, n) => t + n.hours, 0) / hist.length : 0;
  const diff = avg - goal;

  const observations = hist.length
    ? [
        { label: 'BEST NIGHT', text: `${best.day}, ${best.hours.toFixed(1)}H` },
        { label: 'SHORTEST NIGHT', text: `${worst.day}, ${worst.hours.toFixed(1)}H` },
        { label: 'NIGHTS UNDER GOAL', text: `${under} OF ${hist.length} UNDER ${goal}H` },
        {
          label: 'AVERAGE VS GOAL',
          text: `${avg.toFixed(1)}H, ${Math.abs(diff).toFixed(1)}H ${diff >= 0 ? 'OVER' : 'UNDER'} THE ${goal}H GOAL`,
        },
      ]
    : [];

  return (
    <Screen title="SLEEP & CIRCADIAN" back>
      <Button label="LOG SLEEP" onPress={openNew} />

      {hist.length > 0 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg }}>
          <View style={{ flex: 1, gap: space.xs }}>
            <T v="micro" color={colors.muted}>LAST NIGHT</T>
            <T v="hero">{sl.lastNightDuration}</T>
            <T v="caption" color={colors.aura}>ASLEEP {sl.bedTime}</T>
            <T v="caption" color={colors.muted}>WOKE {sl.wakeTime}</T>
            <T v="caption" color={colors.muted} style={{ marginTop: space.sm }}>WEEKLY AVERAGE {sl.weeklyAverage}</T>
          </View>
          <Ring value={sl.sleepScore / 100} size={104} stroke={8}>
            <T v="title">{`${sl.sleepScore}%`}</T>
            <T v="micro" color={colors.muted}>OF GOAL</T>
          </Ring>
        </Card>
      ) : null}

      <View>
        <SectionHeader label={`RECENT SLEEP (${goal}H GOAL • TAP BAR TO EDIT)`} />
        {hist.length === 0 ? (
          <EmptyState title="NO SLEEP RECORDED" hint="LOG LAST NIGHT TO START YOUR CHART." action={{ label: 'LOG SLEEP', onPress: openNew }} />
        ) : (
          <Card>
            <View onLayout={onLayout} accessible accessibilityLabel={`Sleep per night: ${hist.map((n) => `${n.day} ${n.hours} hours`).join(', ')}. Goal ${goal} hours.`}>
              {w > 0 ? (
                <View style={{ position: 'relative', height: CHART_H }}>
                  <Svg width={w} height={CHART_H}>
                    <Line x1={0} x2={w} y1={y(goal)} y2={y(goal)} stroke={colors.muted} strokeWidth={1} strokeDasharray="4 4" />
                    {hist.map((n, i) => {
                      const cx = slot * i + slot / 2;
                      const met = n.hours >= goal;
                      return (
                        <React.Fragment key={n.id ?? `${n.day}-${i}`}>
                          <Rect
                            x={cx - barW / 2}
                            y={y(n.hours)}
                            width={barW}
                            height={y(0) - y(n.hours)}
                            fill={met ? colors.rose : colors.muted}
                            opacity={met ? 1 : 0.35}
                          />
                          <SvgText x={cx} y={y(n.hours) - 5} fontSize={12} fill={colors.muted} textAnchor="middle" fontFamily={fonts.display}>
                            {n.hours}H
                          </SvgText>
                          <SvgText x={cx} y={CHART_H - 6} fontSize={12} fill={colors.muted} textAnchor="middle" fontFamily={fonts.display}>
                            {n.day}
                          </SvgText>
                        </React.Fragment>
                      );
                    })}
                  </Svg>
                  {/* Transparent touch targets over each chart column */}
                  <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row' }}>
                    {hist.map((n, i) => (
                      <Pressable
                        key={n.id ?? `${n.day}-hit-${i}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit sleep record for ${n.date ?? n.day}`}
                        onPress={() => openEdit(n)}
                        style={({ pressed }) => [{ flex: 1 }, pressed && { backgroundColor: colors.pressed }]}
                      />
                    ))}
                  </View>
                </View>
              ) : (
                <View style={{ height: CHART_H }} />
              )}
            </View>
          </Card>
        )}
      </View>

      {hist.length > 0 ? (
        <View>
          <SectionHeader label="SLEEP LOG HISTORY" />
          <View style={{ gap: space.xs }}>
            {[...hist].reverse().map((n, i) => (
              <Card
                key={n.id ?? `${n.day}-row-${i}`}
                onPress={() => openEdit(n)}
                accessibilityLabel={`Edit ${n.date ?? n.day} sleep: ${n.hours} hours`}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.md }}
              >
                <View>
                  <T v="body">{n.date ? `${n.day} • ${formatLocalDateShort(n.date)}` : n.day}</T>
                  {n.bedMinutes !== undefined && n.wakeMinutes !== undefined ? (
                    <T v="micro" color={colors.muted}>{`${clock12(n.bedMinutes)} → ${clock12(n.wakeMinutes)}`}</T>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <T v="title" color={colors.aura}>{`${n.hours.toFixed(1)}H`}</T>
                  <Ionicons name="create-outline" size={18} color={colors.muted} />
                </View>
              </Card>
            ))}
          </View>
        </View>
      ) : null}

      {observations.length > 0 ? (
        <View>
          <SectionHeader label="OBSERVATIONS" />
          <View style={{ gap: space.xs }}>
            {observations.map((o) => (
              <Card key={o.label} style={{ padding: space.md, gap: 2 }}>
                <T v="micro" color={colors.muted}>{o.label}</T>
                <T v="bodyLg">{o.text}</T>
              </Card>
            ))}
          </View>
        </View>
      ) : null}

      <Sheet visible={open} onClose={() => setOpen(false)} title={editingId ? 'EDIT SLEEP RECORD' : 'LOG SLEEP'}>
        {/* Date Selector */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.void, paddingHorizontal: space.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous day"
            onPress={() => setSelectedDate((d) => shiftDateKey(d, -1))}
            style={({ pressed }) => [{ width: hit, height: hit, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="chevron-back" size={18} color={colors.silver} />
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <T v="micro" color={colors.muted}>SLEEP DATE</T>
            <T v="bodyLg">{selectedDate === today ? `TODAY (${formatLocalDateShort(selectedDate)})` : selectedDate}</T>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next day"
            disabled={selectedDate >= today}
            onPress={() => setSelectedDate((d) => (d < today ? shiftDateKey(d, 1) : d))}
            style={({ pressed }) => [
              { width: hit, height: hit, alignItems: 'center', justifyContent: 'center' },
              selectedDate >= today && { opacity: 0.35 },
              pressed && { opacity: 0.6 },
            ]}
          >
            <Ionicons name="chevron-forward" size={18} color={colors.silver} />
          </Pressable>
        </View>

        <TimePicker label="BEDTIME" valueMinutes={bedMinutes} onChange={setBedMinutes} />
        <TimePicker label="WAKE-UP TIME" valueMinutes={wakeMinutes} onChange={setWakeMinutes} />

        <Card style={{ padding: space.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T v="micro" color={colors.muted}>CALCULATED DURATION</T>
          <T v="title" color={validDuration ? colors.aura : colors.rose}>
            {validDuration ? durationLabel(durationHours) : 'INVALID (SAME TIME)'}
          </T>
        </Card>

        {confirmDeleteOpen ? (
          <Card style={{ gap: space.sm, borderColor: colors.rose }}>
            <T v="caption" color={colors.rose}>DELETE THIS SLEEP RECORD?</T>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
              <Button label="CANCEL" variant="secondary" small onPress={() => setConfirmDeleteOpen(false)} />
              <Button label="CONFIRM DELETE" small onPress={handleDelete} />
            </View>
          </Card>
        ) : null}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
          {editingId ? (
            <Button label="DELETE" variant="ghost" onPress={() => setConfirmDeleteOpen(true)} />
          ) : (
            <View />
          )}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button label="CANCEL" variant="secondary" onPress={() => setOpen(false)} />
            <Button label={editingId ? 'SAVE' : 'LOG'} onPress={submit} disabled={!validDuration} />
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}
