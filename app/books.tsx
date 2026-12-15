import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, EmptyState, Field, ProgressBar, Screen, SectionHeader, Sheet, T } from '../src/components/ui';
import { actions, useStore } from '../src/store';
import { colors, hit, space } from '../src/theme';

const STEPS = [-10, -1, 1, 10];

export default function BooksScreen() {
  const s = useStore();
  const { currentlyReading: curr, readThisYear, goalThisYear, shelf } = s.books;
  const pct = curr && curr.totalPages > 0 ? Math.round((curr.currentPage / curr.totalPages) * 100) : 0;

  const [mode, setMode] = useState<'shelf' | 'start' | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(goalThisYear));
  const open = mode !== null;
  const setOpen = (v: boolean) => setMode(v ? 'shelf' : null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [pages, setPages] = useState('');
  const pagesNum = parseInt(pages, 10);
  const valid = title.trim().length > 0 && author.trim().length > 0 && pagesNum > 0;

  const close = () => {
    setOpen(false);
    setTitle('');
    setAuthor('');
    setPages('');
  };
  const submit = () => {
    if (!valid) return;
    if (mode === 'start') actions.startReading({ title, author, totalPages: pagesNum });
    else actions.addBook({ title, author, pages: pagesNum });
    close();
  };

  return (
    <Screen title="PERSONAL LIBRARY" back>
      {!curr ? (
        <EmptyState title="NOTHING ON THE DESK" hint="START A BOOK TO TRACK YOUR PAGES." action={{ label: 'START A BOOK', onPress: () => setMode('start') }} />
      ) : (
      <Card style={{ gap: space.lg }}>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <View
            accessibilityLabel={`Cover: ${curr.title} by ${curr.author}`}
            style={{ width: 96, height: 140, backgroundColor: colors.plum, borderWidth: 1, borderColor: 'rgba(232, 62, 133, 0.3)', padding: space.sm, justifyContent: 'space-between' }}
          >
            <T v="micro" color={colors.rose}>PROMISE PRESS</T>
            <View>
              <T v="body" numberOfLines={3}>{curr.title}</T>
              <T v="micro" color={colors.muted} numberOfLines={2} style={{ marginTop: 2 }}>{curr.author}</T>
            </View>
            <T v="micro" color={colors.aura}>{curr.currentPage}/{curr.totalPages} P</T>
          </View>
          <View style={{ flex: 1, gap: space.xs }}>
            <T v="micro" color={colors.muted}>IN ACTIVE ROTATION</T>
            <T v="title" numberOfLines={3}>{curr.title}</T>
            <T v="caption" color={colors.muted}>BY {curr.author}</T>
            <T v="caption" color={colors.muted}>COMMENCED {curr.startedDate}</T>
          </View>
        </View>

        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T v="caption" color={colors.muted}>PAGE {curr.currentPage} OF {curr.totalPages}</T>
            <T v="caption" color={colors.aura}>{pct}%</T>
          </View>
          <ProgressBar value={pct / 100} height={6} />
        </View>

        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {STEPS.map((d) => (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={`${d > 0 ? 'Add' : 'Remove'} ${Math.abs(d)} ${Math.abs(d) === 1 ? 'page' : 'pages'}`}
              onPress={() => actions.updateBookPages(d)}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: hit,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: pressed ? colors.rose : colors.hairline,
                backgroundColor: colors.void,
              })}
            >
              <T v="bodyLg">{d > 0 ? `+${d}` : `${d}`}</T>
            </Pressable>
          ))}
        </View>
        <Button label="FINISH BOOK" variant="ghost" onPress={actions.finishBook} />
      </Card>
      )}

      <Card style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T v="micro" color={colors.muted}>YEARLY GOAL</T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit yearly reading goal"
            onPress={() => { setGoalDraft(String(goalThisYear)); setGoalOpen(true); }}
            style={({ pressed }) => [pressed && { opacity: 0.6 }]}
          >
            <T v="micro" color={colors.rose}>EDIT GOAL</T>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
          <T v="hero">{readThisYear}</T>
          <T v="title" color={colors.muted}>/ {goalThisYear} BOOKS COMPLETED</T>
        </View>
        <ProgressBar value={goalThisYear > 0 ? readThisYear / goalThisYear : 0} />
      </Card>

      <View>
        <SectionHeader label="LIBRARY SHELF" action={{ label: '+ ADD BOOK', onPress: () => setOpen(true) }} />
        {shelf.length === 0 ? (
          <EmptyState title="SHELF IS EMPTY" hint="ADD A BOOK TO START YOUR LIBRARY." action={{ label: '+ ADD BOOK', onPress: () => setOpen(true) }} />
        ) : (
          <View style={{ gap: space.xs }}>
            {shelf.map((bk, i) => (
              <Card key={`${bk.title}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, padding: space.md }}>
                <View style={{ flex: 1 }}>
                  <T v="body" numberOfLines={2}>{bk.title}</T>
                  <T v="caption" color={colors.muted}>{bk.author} • {bk.pages} PAGES</T>
                </View>
                {bk.status === 'PLANNED' ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Start reading ${bk.title}`}
                    onPress={() => actions.startFromShelf(i)}
                    style={({ pressed }) => ({ minHeight: hit, minWidth: hit, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: pressed ? colors.rose : colors.hairline })}
                  >
                    <T v="caption" color={colors.rose}>START</T>
                  </Pressable>
                ) : (
                  <T v="caption" color={colors.muted}>{bk.status}</T>
                )}
              </Card>
            ))}
          </View>
        )}
      </View>

      <Sheet visible={open} onClose={close} title={mode === 'start' ? 'START A BOOK' : 'ADD BOOK'}>
        <Field label="TITLE" value={title} onChangeText={setTitle} autoCapitalize="characters" placeholder="BOOK TITLE" />
        <Field label="AUTHOR" value={author} onChangeText={setAuthor} autoCapitalize="characters" placeholder="AUTHOR NAME" />
        <Field label="PAGES" value={pages} onChangeText={(t) => setPages(t.replace(/[^0-9]/g, ''))} keyboardType="number-pad" placeholder="320" />
        <Button label={mode === 'start' ? 'START READING' : 'ADD TO SHELF'} onPress={submit} disabled={!valid} />
      </Sheet>

      <Sheet visible={goalOpen} onClose={() => setGoalOpen(false)} title="YEARLY READING GOAL">
        <Field
          label="BOOKS PER YEAR"
          value={goalDraft}
          onChangeText={(t) => setGoalDraft(t.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          placeholder="12"
          autoFocus
        />
        <Button
          label="SAVE GOAL"
          onPress={() => {
            const n = Number.parseInt(goalDraft, 10);
            if (Number.isFinite(n) && n >= 1) {
              actions.setBooksGoal(n);
              setGoalOpen(false);
            }
          }}
          disabled={!goalDraft.trim() || Number.parseInt(goalDraft, 10) < 1}
        />
      </Sheet>
    </Screen>
  );
}
