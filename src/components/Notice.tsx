export interface Note { text: string; undo?: () => void }

/** Says what just changed and offers to put it back. It stays until dismissed, so there is no rush. */
export function Notice({ note, onUndo, onDismiss }: { note: Note | undefined; onUndo: () => void; onDismiss: () => void }) {
  return (
    <div role="status" className="notice-slot">
      {note && (
        <div className="notice">
          <p>{note.text}</p>
          {note.undo && <button className="secondary" onClick={onUndo}>Undo</button>}
          <button className="quiet" onClick={onDismiss}>Dismiss</button>
        </div>
      )}
    </div>
  );
}
