import { useEffect, useState } from 'react';
import { fromLinkData } from '../core/link.ts';
import { linesOf, type Recipe } from '../core/types.ts';
import { saveRecipe } from '../store/drawer.ts';
import { newId } from '../store/id.ts';
import { startFromPhotos } from '../store/reading.ts';
import { Ingredient, TopBar } from '../ui/common.tsx';
import { go } from '../ui/route.ts';
import { showToast } from '../ui/toast.ts';
import { settleDraft } from './Add.tsx';
import { openPasted } from './Paste.tsx';

/** A recipe someone sent as a link. Nothing is kept until they say so. */
export function Get({ data }: { data: string }) {
  const [recipe, setRecipe] = useState<Recipe | null | 'bad'>(null);
  useEffect(() => {
    let gone = false;
    void fromLinkData(data, newId(), Date.now()).then((r) => gone || setRecipe(r ?? 'bad'));
    return () => {
      gone = true;
    };
  }, [data]);
  return (
    <>
      <TopBar title="A recipe for you" />
      <main className="page">
        {recipe === 'bad' && <p className="none">This link is incomplete, so the recipe can’t be opened. Ask for it to be sent again.</p>}
        {recipe && recipe !== 'bad' && (
          <div className="recipe-card" data-kind={recipe.kind ?? 'Any'}>
            <div className="recipe-head">
              <h1>{recipe.title}</h1>
            </div>
            {(recipe.time || recipe.serves || recipe.from) && <p className="aside">{[recipe.time, recipe.serves && `Serves ${recipe.serves}`, recipe.from && `From ${recipe.from}`].filter(Boolean).join(' · ')}</p>}
            {recipe.ingredients && (
              <section className="things">
                <div className="section-head">
                  <h2>Ingredients</h2>
                </div>
                <ul>
                  {linesOf(recipe.ingredients).map((l, i) => (
                    <li key={i} className="thing">
                      <Ingredient line={l} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {recipe.steps && (
              <section className="steps">
                <div className="section-head">
                  <h2>Steps</h2>
                </div>
                <ol>
                  {linesOf(recipe.steps).map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ol>
              </section>
            )}
            {recipe.notes && <p>{recipe.notes}</p>}
          </div>
        )}
      </main>
      <div className="dock">
        {recipe && recipe !== 'bad' ? (
          <button
            className="button button-main"
            onClick={async () => {
              await saveRecipe(recipe);
              go(`recipe/${recipe.id}`, true);
              showToast('Saved on this device');
            }}
          >
            Save it in my drawer
          </button>
        ) : (
          <button className="button" onClick={() => go('', true)}>
            Open my drawer
          </button>
        )}
      </div>
    </>
  );
}

/** Photos or text sent here with another app's Share button. */
export function Shared() {
  useEffect(() => {
    void (async () => {
      if (!('caches' in window)) return go('', true);
      const cache = await caches.open('drawer-shared');
      const requests = await cache.keys();
      const photos: Blob[] = [];
      let words = '';
      for (const r of requests) {
        const response = await cache.match(r);
        if (!response) continue;
        if (r.url.endsWith('/words')) words = await response.text();
        else photos.push(await response.blob());
        await cache.delete(r);
      }
      if (photos.length) {
        await settleDraft();
        go('photo', true);
        await startFromPhotos(photos);
      } else if (words.split('\n').length > 3) await openPasted(words);
      else {
        go('paste', true);
        if (words) showToast('Only an address came along. Copy the recipe’s words instead.');
      }
    })();
  }, []);
  return <TopBar title="Opening what you shared" />;
}
