import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { blankRecipe, KINDS, type Recipe } from '../core/types.ts';
import { drawer, saveDraft, saveRecipe, useDrawer } from '../store/drawer.ts';
import { newId } from '../store/id.ts';
import { addPhoto, turned } from '../store/photos.ts';
import { readPages } from '../store/reading.ts';
import { Photo, PhotoView, Sheet, TopBar } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';
import { go, goBack } from '../ui/route.ts';
import { showToast } from '../ui/toast.ts';
import { PhotoInput } from './Add.tsx';

/** A text box that grows with what is in it. */
function Words({ value, onChange, label, hint, rows = 3 }: { value: string; onChange: (v: string) => void; label: string; hint: string; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  useEffect(() => {
    const box = ref.current!;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight + 4}px`;
  }, [value]);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <small id={`${id}-hint`}>{hint}</small>
      <textarea id={id} ref={ref} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={`${id}-hint`} />
    </div>
  );
}

function Line({ value, onChange, label, placeholder = '', children }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; children?: ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
      {children}
    </div>
  );
}

export function Edit({ id }: { id?: string }) {
  const { ready, recipes, draft } = useDrawer();
  if (!ready) return <TopBar title="" />;
  const old = id ? recipes.find((r) => r.id === id) : undefined;
  if (id && !old) {
    return (
      <>
        <TopBar title="Edit" />
        <main className="page">
          <p className="none">This recipe isn’t in the drawer any more.</p>
        </main>
      </>
    );
  }
  const mine = draft && (id ? draft.recipe.id === id : draft.isNew) ? draft : null;
  return <Form key={id ?? 'new'} first={mine?.recipe ?? old} isNew={!old} />;
}

const without = (r: Recipe, key: 'kind' | 'dish'): Recipe => {
  const copy = { ...r };
  delete copy[key];
  return copy;
};

function Form({ first, isNew }: { first: Recipe | undefined; isNew: boolean }) {
  const [recipe, setRecipe] = useState(() => first ?? blankRecipe(newId(), Date.now()));
  const [viewing, setViewing] = useState<number | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef<Recipe | null>(null);

  // What is typed is kept as it is typed, so a phone call can't lose it.
  const change = (patch: Partial<Recipe>) => {
    const next = { ...(latest.current ?? recipe), ...patch };
    latest.current = next;
    setRecipe(next);
    clearTimeout(waiting.current);
    waiting.current = setTimeout(() => void saveDraft({ recipe: latest.current!, isNew }), 400);
  };
  useEffect(
    () => () => {
      if (!waiting.current || !latest.current) return;
      clearTimeout(waiting.current);
      void saveDraft({ recipe: latest.current, isNew });
    },
    [isNew]
  );
  const stopKeeping = () => {
    clearTimeout(waiting.current);
    waiting.current = undefined;
    latest.current = null;
  };

  const add = async (files: FileList | null, to: 'dish' | 'pages') => {
    const ids: string[] = [];
    for (const f of [...(files ?? [])]) {
      try {
        ids.push(await addPhoto(f));
      } catch {
        showToast('That file couldn’t be opened as a photo.');
      }
    }
    if (!ids.length) return;
    if (to === 'dish') change({ dish: ids[0]! });
    else change({ pages: [...(latest.current ?? recipe).pages, ...ids] });
  };

  const save = async () => {
    if (!recipe.title.trim()) {
      setAsked(true);
      titleRef.current?.focus();
      return;
    }
    setSaving(true);
    stopKeeping();
    try {
      await saveRecipe({ ...recipe, title: recipe.title.trim() }, true);
    } catch {
      setSaving(false);
      showToast('It couldn’t be saved. The phone may be out of space.');
      return;
    }
    if (!/^#\/(?:new|edit)\b/.test(window.location.hash)) return; // Already somewhere else.
    if (isNew) go(`recipe/${recipe.id}`, true);
    else goBack(`recipe/${recipe.id}`);
    showToast(drawer().broken ? 'Added, but only until you close this page' : 'Saved on this device');
  };

  const pick = photo !== null ? recipe.pages.indexOf(photo) : -1;

  return (
    <form
      className="edit"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <TopBar title={isNew ? 'New recipe' : 'Edit recipe'} />
      <main className="page">
        {recipe.pages.length > 0 && (
          <section className="field" aria-label="Photos of the recipe">
            <div className="edit-pages">
              {recipe.pages.map((p, i) => (
                <button type="button" key={p} onClick={() => setPhoto(p)} aria-label={`Photo ${i + 1} of the recipe`}>
                  <Photo id={p} small alt="" />
                </button>
              ))}
              <PhotoInput multiple className="edit-more" onFiles={(f) => void add(f, 'pages')}>
                <Icon name="plus" />
                <span className="hidden">Add another photo of the recipe</span>
              </PhotoInput>
            </div>
            {!recipe.ingredients.trim() && !recipe.steps.trim() && (
              <>
                <small>The photo can be the recipe. Give it a name and it’s ready to save.</small>
                <div className="row">
                  <button
                    type="button"
                    className="small"
                    onClick={async () => {
                      stopKeeping();
                      await saveDraft({ recipe, isNew });
                      go('photo', true);
                      await readPages(recipe.pages);
                    }}
                  >
                    Read the words from it
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        <div className={`field${asked && !recipe.title.trim() ? ' is-missing' : ''}`}>
          <label htmlFor="title">Name</label>
          <input id="title" ref={titleRef} className="title-input" type="text" value={recipe.title} onChange={(e) => change({ title: e.target.value })} autoComplete="off" autoFocus={isNew && !recipe.title && !recipe.pages.length} aria-invalid={asked && !recipe.title.trim()} />
          {asked && !recipe.title.trim() && <small role="alert">A recipe needs a name to be saved.</small>}
        </div>

        <fieldset className="field">
          <legend>Kind</legend>
          <div className="chips chips-wrap">
            {KINDS.map((k) => (
              <button
                type="button"
                key={k}
                data-kind={k}
                aria-pressed={recipe.kind === k}
                onClick={() => {
                  if (recipe.kind !== k) return change({ kind: k });
                  latest.current = without(latest.current ?? recipe, 'kind');
                  change({});
                }}
              >
                {k}
              </button>
            ))}
          </div>
        </fieldset>

        <Words label="Ingredients" hint="One on each line. End a line with a colon to make it a heading." rows={6} value={recipe.ingredients} onChange={(ingredients) => change({ ingredients })} />
        <Words label="Steps" hint="One on each line, without numbers." rows={6} value={recipe.steps} onChange={(steps) => change({ steps })} />

        <div className="pair">
          <Line label="Serves" placeholder="4" value={recipe.serves} onChange={(serves) => change({ serves })} />
          <Line label="Time" placeholder="40 min" value={recipe.time} onChange={(time) => change({ time })} />
        </div>
        <Line label="From" placeholder="A person, a book or a site" value={recipe.from} onChange={(from) => change({ from })} />
        <Words label="Notes" hint="What you changed, what goes with it." rows={2} value={recipe.notes} onChange={(notes) => change({ notes })} />

        <section className="field" aria-label="Photo of the dish">
          <b className="label">Photo of the dish</b>
          {recipe.dish ? (
            <div className="dish">
              <Photo id={recipe.dish} small alt="The dish" />
              <div className="row">
                <PhotoInput className="small" onFiles={(f) => void add(f, 'dish')}>
                  Change
                </PhotoInput>
                <button
                  type="button"
                  className="small quiet"
                  onClick={() => {
                    latest.current = without(latest.current ?? recipe, 'dish');
                    change({});
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <div className="row">
              <PhotoInput camera className="small" onFiles={(f) => void add(f, 'dish')}>
                <Icon name="camera" /> Take one
              </PhotoInput>
              <PhotoInput className="small" onFiles={(f) => void add(f, 'dish')}>
                <Icon name="photos" /> Choose one
              </PhotoInput>
            </div>
          )}
        </section>
        {recipe.pages.length === 0 && (
          <PhotoInput multiple className="text" onFiles={(f) => void add(f, 'pages')}>
            Add a photo of the written recipe
          </PhotoInput>
        )}
        <button
          type="button"
          className="text text-danger"
          onClick={() => {
            stopKeeping();
            void saveDraft(null);
            goBack();
            showToast(isNew ? 'Thrown away' : 'Your changes were not saved');
          }}
        >
          {isNew ? 'Throw this away' : 'Leave it as it was'}
        </button>
      </main>
      <div className="dock">
        <button className="button button-main" type="submit" disabled={saving}>
          Save recipe
        </button>
      </div>

      {photo !== null && pick >= 0 && (
        <Sheet title="Photo of the recipe" onClose={() => setPhoto(null)}>
          <div className="ways">
            <button type="button" className="way" onClick={() => (setViewing(pick), setPhoto(null))}>
              <span className="way-icon">
                <Icon name="search" />
              </span>
              <b>Look at it</b>
            </button>
            <button
              type="button"
              className="way"
              onClick={async () => {
                const next = await turned(photo, 1);
                change({ pages: (latest.current ?? recipe).pages.map((p) => (p === photo ? next : p)) });
                setPhoto(next);
              }}
            >
              <span className="way-icon">
                <Icon name="turn" />
              </span>
              <b>Turn it</b>
            </button>
            <button
              type="button"
              className="way way-danger"
              onClick={() => {
                change({ pages: (latest.current ?? recipe).pages.filter((p) => p !== photo) });
                setPhoto(null);
              }}
            >
              <span className="way-icon">
                <Icon name="trash" />
              </span>
              <b>Remove it</b>
            </button>
          </div>
        </Sheet>
      )}
      {viewing !== null && <PhotoView ids={recipe.pages} start={viewing} alt="Photo of the recipe" onClose={() => setViewing(null)} />}
    </form>
  );
}
