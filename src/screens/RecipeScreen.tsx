import { useState } from 'react';
import { scaleLine, scaleServes, servingsIn } from '../core/amounts.ts';
import { asText } from '../core/backup.ts';
import { toLinkData } from '../core/link.ts';
import { isHeading, linesOf, type Recipe } from '../core/types.ts';
import { addShopping, putBack, removeRecipe, saveRecipe, useDrawer } from '../store/drawer.ts';
import { blobOf } from '../store/photos.ts';
import { dayOf, Ingredient, Photo, PhotoView, readDay, Sheet, TopBar } from '../ui/common.tsx';
import { Drawing, Icon } from '../ui/icons.tsx';
import { go, goBack } from '../ui/route.ts';
import { showToast } from '../ui/toast.ts';

const SIZES: [number, string][] = [
  [0.5, '½'],
  [1, '1'],
  [2, '2'],
  [3, '3'],
];

async function copy(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showToast(done);
  } catch {
    showToast('This browser didn’t allow copying.');
  }
}

function ShareSheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const photos = [...recipe.pages, ...(recipe.dish ? [recipe.dish] : [])];
  const words = Boolean(recipe.ingredients.trim() || recipe.steps.trim());
  const send = async (data: ShareData, fallback: () => Promise<void>) => {
    onClose();
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) await navigator.share(data);
      else await fallback();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') await fallback();
    }
  };
  return (
    <Sheet title="Share this recipe" onClose={onClose}>
      <div className="ways">
        {words && (
          <button
            className="way"
            onClick={async () => {
              const url = `${window.location.href.split('#')[0]}#/get/${await toLinkData(recipe)}`;
              await send({ title: recipe.title, text: `${recipe.title}, a recipe for you`, url }, () => copy(url, 'Link copied. Paste it into a message.'));
            }}
          >
            <span className="way-icon">
              <Icon name="link" />
            </span>
            <span>
              <b>Send a link</b>
              <small>They open it and save it in their own drawer. It carries the words, not the photos.</small>
            </span>
          </button>
        )}
        {photos.length > 0 && (
          <button
            className="way"
            onClick={async () => {
              const blobs = (await Promise.all(photos.map((id) => blobOf(id)))).filter((b) => b !== null);
              const files = blobs.map((b, i) => new File([b], `${recipe.title.replace(/[^\w -]/g, '') || 'recipe'}${blobs.length > 1 ? ` ${i + 1}` : ''}.jpg`, { type: b.type }));
              await send({ files, title: recipe.title }, async () => {
                for (const f of files) {
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(f);
                  a.download = f.name;
                  a.click();
                }
                showToast(files.length > 1 ? 'Photos saved to your downloads' : 'Photo saved to your downloads');
              });
            }}
          >
            <span className="way-icon">
              <Icon name="photos" />
            </span>
            <span>
              <b>{photos.length > 1 ? 'Send the photos' : 'Send the photo'}</b>
              <small>As ordinary pictures</small>
            </span>
          </button>
        )}
        {words && (
          <button
            className="way"
            onClick={() => {
              onClose();
              void copy(asText(recipe), 'Recipe copied');
            }}
          >
            <span className="way-icon">
              <Icon name="copy" />
            </span>
            <span>
              <b>Copy as text</b>
              <small>For an email, a note or a message</small>
            </span>
          </button>
        )}
        <button
          className="way"
          onClick={() => {
            onClose();
            setTimeout(() => window.print(), 250);
          }}
        >
          <span className="way-icon">
            <Icon name="print" />
          </span>
          <span>
            <b>Print</b>
            <small>On one page, without the buttons</small>
          </span>
        </button>
      </div>
    </Sheet>
  );
}

export function RecipeScreen({ id }: { id: string }) {
  const { recipes, ready } = useDrawer();
  const recipe = recipes.find((r) => r.id === id);
  const [by, setBy] = useState(1);
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  const [sheet, setSheet] = useState<'share' | 'more' | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);

  if (!recipe) {
    return (
      <>
        <TopBar title="Recipe" />
        <main className="page">{ready && <p className="none">This recipe isn’t in the drawer any more.</p>}</main>
      </>
    );
  }
  const things = linesOf(recipe.ingredients);
  const steps = linesOf(recipe.steps);
  const toBuy = things.filter((t, i) => !isHeading(t) && !ticked.has(i));
  const serves = recipe.serves && (servingsIn(recipe.serves) ? scaleServes(recipe.serves, by) : recipe.serves);
  const photos = recipe.pages;
  const amountsInSteps = by !== 1 && steps.some((s) => /(?:\d|[¼½¾⅓⅔⅛])\s*(?:cups?|c|teaspoons?|tablespoons?|tsps?|tbsps?|t|pounds?|lbs?|oz|g|ml)\b/i.test(s));

  return (
    <article className="recipe">
      <TopBar title="">
        <button className="round" aria-pressed={recipe.favorite} aria-label="Favorite" onClick={() => void saveRecipe({ ...recipe, favorite: !recipe.favorite })}>
          <Icon name="heart" filled={recipe.favorite} />
        </button>
        <button className="round" aria-label="Share" onClick={() => setSheet('share')}>
          <Icon name="share" />
        </button>
        <button className="round" aria-label="More" onClick={() => setSheet('more')}>
          <Icon name="more" />
        </button>
      </TopBar>

      <main className="page">
        {recipe.dish && <Photo id={recipe.dish} alt={recipe.title} className="hero" />}
        <div className="recipe-card" data-kind={recipe.kind ?? 'Any'}>
          <div className="recipe-head">
            <h1>{recipe.title}</h1>
            {!recipe.dish && <Drawing kind={recipe.kind} />}
          </div>
          {(recipe.from || serves || recipe.time) && (
            <ul className="facts">
              {recipe.time && (
                <li>
                  <Icon name="clock" />
                  {recipe.time}
                </li>
              )}
              {serves && (
                <li>
                  <Icon name="people" />
                  {/^\d+(?:\s*(?:-|–|to)\s*\d+)?$|^[\d½]+$/.test(serves.trim()) ? `Serves ${serves}` : serves}
                </li>
              )}
              {recipe.from && <li>From {recipe.from}</li>}
            </ul>
          )}

          {things.length > 0 && (
            <section aria-label="Ingredients" className="things">
              <div className="section-head">
                <h2>Ingredients</h2>
                <div className="sizes" role="group" aria-label="Batch size">
                  {SIZES.map(([n, label]) => (
                    <button key={n} aria-pressed={by === n} aria-label={n === 0.5 ? 'Half the recipe' : n === 1 ? 'As written' : `${n} times the recipe`} onClick={() => setBy(n)}>
                      {label}×
                    </button>
                  ))}
                </div>
              </div>
              <ul>
                {things.map((t, i) =>
                  isHeading(t) ? (
                    <li key={i} className="thing-head">
                      {t.slice(0, -1)}
                    </li>
                  ) : (
                    <li key={i}>
                      <label className="thing">
                        <input
                          type="checkbox"
                          checked={ticked.has(i)}
                          onChange={() => {
                            const next = new Set(ticked);
                            if (!next.delete(i)) next.add(i);
                            setTicked(next);
                          }}
                        />
                        <Ingredient line={scaleLine(t, by)} />
                      </label>
                    </li>
                  )
                )}
              </ul>
              <button
                className="small no-print"
                disabled={!toBuy.length}
                onClick={async () => {
                  await addShopping(
                    toBuy.map((t) => scaleLine(t, by)),
                    recipe.title
                  );
                  showToast(`${toBuy.length} added to your shopping list`, { label: 'Open it', run: () => go('shopping') });
                }}
              >
                <Icon name="basket" />
                {ticked.size && toBuy.length ? `Add the other ${toBuy.length} to shopping` : 'Add to shopping list'}
              </button>
            </section>
          )}

          {steps.length > 0 && (
            <section aria-label="Steps" className="steps">
              <div className="section-head">
                <h2>Steps</h2>
              </div>
              {amountsInSteps && <p className="aside">The amounts inside the steps are for the recipe as written.</p>}
              <ol>
                {steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </section>
          )}

          {recipe.notes.trim() && (
            <section aria-label="Notes" className="notes">
              <div className="section-head">
                <h2>Notes</h2>
              </div>
              <p>{recipe.notes.trim()}</p>
            </section>
          )}

          {photos.length > 0 && (
            <section aria-label="Photos of the recipe" className="pages">
              {(things.length > 0 || steps.length > 0) && (
                <div className="section-head">
                  <h2>{photos.length > 1 ? 'The original photos' : 'The original photo'}</h2>
                </div>
              )}
              <div className={things.length || steps.length ? 'pages-row' : 'pages-full'}>
                {photos.map((p, i) => (
                  <button key={p} onClick={() => setViewing(i)} aria-label={`Open photo ${i + 1} of ${photos.length}`}>
                    <Photo id={p} small={things.length > 0 || steps.length > 0} alt="" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {recipe.made.length > 0 && (
            <p className="made no-print">
              Made {recipe.made.length === 1 ? 'once' : `${recipe.made.length} times`}, {recipe.made.length === 1 ? 'on' : 'last on'} {readDay(recipe.made[recipe.made.length - 1]!)}
            </p>
          )}
        </div>
      </main>

      <div className="dock">
        <button className="button button-main" onClick={() => go(`cook/${recipe.id}${by === 1 ? '' : `/${by}`}`)}>
          <Icon name="flame" />
          Start cooking
        </button>
      </div>

      {sheet === 'share' && <ShareSheet recipe={recipe} onClose={() => setSheet(null)} />}
      {sheet === 'more' && (
        <Sheet title={recipe.title} onClose={() => setSheet(null)}>
          <div className="ways">
            <button className="way" onClick={() => (setSheet(null), go(`edit/${recipe.id}`))}>
              <span className="way-icon">
                <Icon name="pencil" />
              </span>
              <b>Edit</b>
            </button>
            <button
              className="way"
              onClick={() => {
                setSheet(null);
                const today = dayOf(new Date());
                void saveRecipe({ ...recipe, made: [...recipe.made, today] });
                showToast('Marked as made today', { label: 'Undo', run: () => void saveRecipe(recipe) });
              }}
            >
              <span className="way-icon">
                <Icon name="check" />
              </span>
              <b>I made this today</b>
            </button>
            <button
              className="way way-danger"
              onClick={async () => {
                setSheet(null);
                goBack();
                const gone = await removeRecipe(recipe.id);
                if (gone) showToast(`${gone.title} deleted`, { label: 'Undo', run: () => void putBack(gone) });
              }}
            >
              <span className="way-icon">
                <Icon name="trash" />
              </span>
              <b>Delete</b>
            </button>
          </div>
        </Sheet>
      )}
      {viewing !== null && <PhotoView ids={photos} start={viewing} alt={`Photo of ${recipe.title}`} onClose={() => setViewing(null)} />}
    </article>
  );
}
