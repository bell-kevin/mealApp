import type { ReactNode } from 'react';
import { drawer, saveDraft, saveRecipe, startDraft } from '../store/drawer.ts';
import { startFromPhotos } from '../store/reading.ts';
import { Sheet } from '../ui/common.tsx';
import { Icon, type IconName } from '../ui/icons.tsx';
import { go } from '../ui/route.ts';

/** An unfinished recipe is put in the drawer rather than lost when another is started. */
export async function settleDraft(): Promise<void> {
  const draft = drawer().draft;
  if (!draft) return;
  const r = draft.recipe;
  if (r.title.trim() || r.ingredients.trim() || r.steps.trim() || r.notes.trim() || r.pages.length || r.dish) {
    await saveRecipe({ ...r, title: r.title.trim() || 'Unfinished recipe' }, true);
  } else await saveDraft(null);
}

export async function addFromPhotos(list: FileList | null): Promise<void> {
  const files = [...(list ?? [])];
  if (!files.length) return;
  await settleDraft();
  go('photo');
  await startFromPhotos(files);
}

export function PhotoInput({ camera = false, multiple = false, onFiles, className, children }: { camera?: boolean; multiple?: boolean; onFiles: (files: FileList | null) => void; className: string; children: ReactNode }) {
  return (
    <label className={className}>
      <input
        type="file"
        accept="image/*"
        {...(camera ? { capture: 'environment' as const } : {})}
        multiple={multiple}
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {children}
    </label>
  );
}

function Way({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <>
      <span className="way-icon">
        <Icon name={icon} />
      </span>
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
    </>
  );
}

export function AddSheet({ onClose }: { onClose: () => void }) {
  const photos = (files: FileList | null) => {
    if (!files?.length) return;
    onClose();
    void addFromPhotos(files);
  };
  return (
    <Sheet title="Add a recipe" onClose={onClose}>
      <div className="ways">
        <PhotoInput camera className="way way-main" onFiles={photos}>
          <Way icon="camera" title="Take a photo of a recipe" text="A card, a cookbook page or a clipping" />
        </PhotoInput>
        <PhotoInput multiple className="way" onFiles={photos}>
          <Way icon="photos" title="Choose photos" text="Front and back of a card, or a screenshot" />
        </PhotoInput>
        <button
          className="way"
          onClick={() => {
            onClose();
            go('paste');
          }}
        >
          <Way icon="paste" title="Paste a recipe" text="Text copied from a website or a message" />
        </button>
        <button
          className="way"
          onClick={async () => {
            onClose();
            await settleDraft();
            await saveDraft(startDraft());
            go('new');
          }}
        >
          <Way icon="pencil" title="Write it yourself" text="Start with an empty card" />
        </button>
      </div>
    </Sheet>
  );
}
