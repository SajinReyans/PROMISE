import React, { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { Button, Card, EmptyState, Field, Ring, Sheet, Screen, SectionHeader, T } from '../src/components/ui';
import { actions, parseClock, useStore } from '../src/store';
import { colors, fonts, space } from '../src/theme';

const CHART_H = 180;
const TOP = 18;
const BOTTOM = 22;

export default function SleepScreen() {
  const s = useStore();
  const sl = s.sleep;
  const goal = s.user.sleepGoalHours;
  const hist = sl.history;
  const [w, setW] = useState(0);
  const [open, setOpen] = useState(false);
  const [bed, setBed] = useState('');
  const [wake, setWake] = useState('');
  const [bad, setBad] = useState(false);
  const openSheet = () => {
    setBed('');
    setWake('');
    setBad(false);
    setOpen(true);
  };
  const submit = () => {
    if (parseClock(bed) === null || parseClock(wake) === null || !actions.logSleep({ bed, wake })) {
      setBad(true);
      return;
    }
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
      <Button label="LOG SLEEP" onPress={openSheet} />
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
        <SectionHeader label={`RECENT SLEEP (${goal}H GOAL)`} />
        {hist.length === 0 ? (
          <EmptyState title="NO SLEEP RECORDED" hint="LOG LAST NIGHT TO START YOUR CHART." action={{ label: 'LOG SLEEP', onPress: openSheet }} />
        ) : (
          <Card>
            <View onLayout={onLayout} accessible accessibilityLabel={`Sleep per night: ${hist.map((n) => `${n.day} ${n.hours} hours`).join(', ')}. Goal ${goal} hours.`}>
              {w > 0 ? (
                <Svg width={w} height={CHART_H}>
                  <Line x1={0} x2={w} y1={y(goal)} y2={y(goal)} stroke={colors.muted} strokeWidth={1} strokeDasharray="4 4" />
                  {hist.map((n, i) => {
                    const cx = slot * i + slot / 2;
                    const met = n.hours >= goal;
                    return (
                      <React.Fragment key={`${n.day}-${i}`}>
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
              ) : (
                <View style={{ height: CHART_H }} />
              )}
            </View>
          </Card>
        )}
      </View>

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
      <Sheet visible={open} onClose={() => setOpen(false)} title="LOG SLEEP">
        <Field label="BEDTIME" value={bed} onChangeText={(v) => { setBed(v); setBad(false); }} placeholder="23:15" autoCapitalize="characters" autoFocus />
        <Field label="WAKE TIME" value={wake} onChangeText={(v) => { setWake(v); setBad(false); }} placeholder="06:45" autoCapitalize="characters" returnKeyType="done" onSubmitEditing={submit} />
        {bad ? <T v="caption" color={colors.rose}>USE A TIME LIKE 23:15</T> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm }}>
          <Button label="CANCEL" variant="secondary" onPress={() => setOpen(false)} />
          <Button label="SAVE" onPress={submit} disabled={!bed.trim() || !wake.trim()} />
        </View>
      </Sheet>
    </Screen>
  );
}
