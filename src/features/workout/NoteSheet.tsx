import { useState } from 'react';
import { Sheet } from '../../components/Sheet';

/** One lasting note per machine: seat position, grip, technique. It stands below the name of the exercise */
export function NoteSheet({
  name,
  note,
  onSave,
  onClose,
}: {
  name: string;
  note?: string;
  onSave: (note: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(note ?? '');
  const save = () => {
    if (text.trim() !== (note ?? '')) onSave(text.trim());
    onClose();
  };
  return (
    <Sheet
      title="Notiz"
      subtitle={`${name}, steht ab jetzt immer dabei`}
      onClose={save}
      footer={
        <button type="submit" form="note" className="btn-primary mb-1 w-full min-h-[60px] px-4 text-[1.0625rem]">
          Speichern
        </button>
      }
    >
      <form
        id="note"
        className="px-4 pt-2 pb-3"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          type="text"
          autoFocus
          aria-label="Notiz"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="z. B. Sitzstufe 4"
          className="field placeholder:text-ink-3"
        />
      </form>
    </Sheet>
  );
}
