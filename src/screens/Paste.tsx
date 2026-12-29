import { useState } from 'react';
import { guessKind, parseText, type Placed } from '../core/parse.ts';
import { saveDraft, startDraft } from '../store/drawer.ts';
import { TopBar } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';
import { go } from '../ui/route.ts';
import { showToast } from '../ui/toast.ts';
import { settleDraft } from './Add.tsx';

const join = (list: Placed[]) => list.map((p) => p.text).join('\n');

export async function openPasted(text: string): Promise<void> {
  const p = parseText(text);
  await settleDraft();
  const kind = guessKind(p.title);
  await saveDraft(startDraft({ title: p.title, ...(kind ? { kind } : {}), from: p.from, serves: p.serves, time: p.time, ingredients: join(p.ingredients), steps: join(p.steps), notes: join(p.notes) }));
  go('new', true);
}

export function Paste() {
  const [text, setText] = useState('');
  const onlyLink = /^\s*https?:\/\/\S+\s*$/.test(text);
  return (
    <>
      <TopBar title="Paste a recipe" />
      <main className="page">
        <p>On the recipe’s page, press and hold on the words, choose Select all, then Copy. Extra words around the recipe are fine.</p>
        {'clipboard' in navigator && 'readText' in navigator.clipboard && (
          <button
            className="button"
            onClick={async () => {
              try {
                setText(await navigator.clipboard.readText());
              } catch {
                showToast('Press and hold in the box, then choose Paste.');
              }
            }}
          >
            <Icon name="paste" />
            Paste what I copied
          </button>
        )}
        <div className="field">
          <label htmlFor="pasted">The recipe</label>
          <textarea id="pasted" className="pasted" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        {onlyLink && (
          <div className="note" role="status">
            <p>That’s only the address. This page can’t open other sites for you, so copy the recipe’s words instead.</p>
          </div>
        )}
      </main>
      <div className="dock">
        <button className="button button-main" disabled={!text.trim() || onlyLink} onClick={() => void openPasted(text)}>
          Sort it into a recipe
        </button>
      </div>
    </>
  );
}
