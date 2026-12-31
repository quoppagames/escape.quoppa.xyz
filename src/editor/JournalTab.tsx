import { MessageSquareQuote, NotebookPen, UserRound } from 'lucide-react';
import { uniqueId } from '../engine/edit';
import { useEditorStore } from '../store/useEditorStore';
import { useGameStore } from '../store/useGameStore';
import type { Clue, Person } from '../types/level.schema';
import { ask } from '../ui/Ask';
import { AddButton, DeleteButton, Field, ImageField, Section, Select, Text, UploadButton } from './controls';
import { ConditionList } from './Logic';
import { ListRow } from './SceneTab';

const useJournal = () => useGameStore((s) => s.level!).journal;

export function JournalList() {
  const { people, clues } = useJournal(), { selection, select, edit } = useEditorStore();
  const addPerson = () => { const id = uniqueId('person', people.map((p) => p.id)); edit((l) => { l.journal.people.push({ id, name: 'New person', role: '', about: '', known: true, later: [] }); }); select({ kind: 'person', id }); };
  const addClue = () => { const id = uniqueId('clue', clues.map((c) => c.id)); edit((l) => { l.journal.clues.push({ id, title: 'New clue', text: 'What the player learns.', said: false }); }); select({ kind: 'clue', id }); };
  return (
    <>
      <Section title="Clues" action={<AddButton label="Clue" onClick={addClue} />}>
        {clues.length ? <ul>{clues.map((c) => <ListRow key={c.id} on={selection?.kind === 'clue' && selection.id === c.id} label={c.title} icon={c.said ? <MessageSquareQuote /> : <NotebookPen />} onClick={() => select({ kind: 'clue', id: c.id })} />)}</ul> : <p className="text-[13px] text-mist">Things worth remembering. Add one, then use the action "Add to journal" on a hotspot. Players only see a journal if the room has something for it.</p>}
      </Section>
      <Section title="People" action={<AddButton label="Person" onClick={addPerson} />}>
        {people.length ? <ul>{people.map((p) => <ListRow key={p.id} on={selection?.kind === 'person' && selection.id === p.id} label={p.name} icon={<UserRound />} onClick={() => select({ kind: 'person', id: p.id })} />)}</ul> : <p className="text-[13px] text-mist">Suspects, witnesses and anyone else in the story.</p>}
      </Section>
    </>
  );
}

export function JournalInspector() {
  const { people, clues, look, story } = useJournal(), { selection, select, edit } = useEditorStore();
  const clue = selection?.kind === 'clue' && clues.find((c) => c.id === selection.id), person = selection?.kind === 'person' && people.find((p) => p.id === selection.id);
  if (clue) {
    const set = (fn: (c: Clue) => void, k?: string) => edit((l) => { const c = l.journal.clues.find((x) => x.id === clue.id); if (c) fn(c); }, k && `${clue.id}-${k}`);
    return (
      <>
        <Section title="Clue"><div className="space-y-3">
          <Field label="Title"><Text value={clue.title} maxLength={80} onChange={(v) => set((c) => { c.title = v; }, 'title')} /></Field>
          <Field label="Kind"><Select value={clue.said ? 'said' : 'fact'} options={[['fact', 'Something learned'], ['said', 'Something said']]} onChange={(v) => set((c) => { c.said = v === 'said'; })} /></Field>
          <Field label="Handwriting"><Select value={clue.hand ?? 'own'} options={[['own', 'The player\'s'], ['child', 'Somebody else\'s, like a child\'s']]} onChange={(v) => set((c) => { if (v === 'child') c.hand = v; else delete c.hand; })} /></Field>
          <Field label="Person"><Select value={clue.personId ?? ''} options={[['', 'Nobody'], ...people.map((p) => [p.id, p.name] as const)]} onChange={(v) => set((c) => { if (v) c.personId = v; else delete c.personId; })} /></Field>
          <Field label="Text"><Text area rows={5} value={clue.text} maxLength={600} onChange={(v) => set((c) => { c.text = v; }, 'text')} /></Field>
          {clue.image ? <ImageField label="Picture" src={clue.image} onChange={(p) => set((c) => { c.image = p; })} /> : <UploadButton kind="image" label="Add a picture" onUploaded={(p) => set((c) => { c.image = p; })} />}
        </div></Section>
        <div className="p-4"><DeleteButton label="Delete clue" onClick={async () => { if (!(await ask({ title: `Delete "${clue.title}"?`, body: 'Rules that need it are removed too. You can undo this.', confirm: 'Delete clue', danger: true }))) return; edit((l) => { l.journal.clues = l.journal.clues.filter((c) => c.id !== clue.id); }); select(null); }} /></div>
      </>
    );
  }
  if (person) {
    const set = (fn: (p: Person) => void, k?: string) => edit((l) => { const p = l.journal.people.find((x) => x.id === person.id); if (p) fn(p); }, k && `${person.id}-${k}`);
    return (
      <>
        <Section title="Person"><div className="space-y-3">
          <Field label="Name"><Text value={person.name} maxLength={60} onChange={(v) => set((p) => { p.name = v; }, 'name')} /></Field>
          <Field label="Who they are"><Text value={person.role} maxLength={80} placeholder="The cook" onChange={(v) => set((p) => { p.role = v; }, 'role')} /></Field>
          <Field label="About"><Text area rows={5} value={person.about} maxLength={600} onChange={(v) => set((p) => { p.about = v; }, 'about')} /></Field>
          <Field label="In the journal"><Select value={person.known ? 'start' : 'later'} options={[['start', 'From the start'], ['later', 'After a clue about them']]} onChange={(v) => set((p) => { p.known = v === 'start'; })} /></Field>
          {person.portrait ? <ImageField label="Portrait" src={person.portrait} onChange={(s) => set((p) => { p.portrait = s; })} /> : <UploadButton kind="image" label="Add a portrait" onUploaded={(s) => set((p) => { p.portrait = s; })} />}
        </div></Section>
        <div className="p-4"><DeleteButton label="Delete person" onClick={() => { edit((l) => { l.journal.people = l.journal.people.filter((p) => p.id !== person.id); }); select(null); }} /></div>
      </>
    );
  }
  return (
    <>
      <Section title="Journal"><div className="space-y-3">
        <p className="text-[13px] text-mist">Choose a clue or a person to edit them.</p>
        <Field label="It looks like"><Select value={look} options={[['notebook', 'An old notebook'], ['casefile', 'A case file']]} onChange={(v) => edit((l) => { l.journal.look = v; })} /></Field>
      </div></Section>
      <Section title="The story so far" action={<AddButton label="Part" onClick={() => edit((l) => { l.journal.look = 'casefile'; l.journal.story.push({ id: uniqueId('part', story.map((x) => x.id)), when: [], text: 'What the player knows by now.' }); })} />}>
        <p className="mb-2 text-[13px] text-mist">What the player knows, in plain words. Each part is written down once its conditions pass. A case file shows it, and an old notebook does not.</p>
        <div className="space-y-3">{story.map((x, i) => (
          <div key={x.id} className="space-y-2 rounded-lg border border-line bg-raised/60 p-2.5">
            <Field label={`Part ${i + 1}`}><Text area rows={3} value={x.text} maxLength={500} onChange={(v) => edit((l) => { l.journal.story[i].text = v || ' '; }, `story-${i}`)} /></Field>
            <ConditionList empty="Known from the start" value={x.when} onChange={(c) => edit((l) => { l.journal.story[i].when = c; }, `story-${i}-w`)} />
            <button className="text-xs text-mist hover:text-oxblood" onClick={() => edit((l) => { l.journal.story.splice(i, 1); })}>Remove part</button>
          </div>
        ))}</div>
      </Section>
    </>
  );
}
