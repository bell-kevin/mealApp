import { useDeferredValue, useMemo, useState } from 'react';
import { findRecipes, type Order } from '../core/search.ts';
import { minutesOf } from '../core/parse.ts';
import { type Kind, KINDS, type Recipe } from '../core/types.ts';
import { exampleRecipes } from '../examples.ts';
import { isDuck, useOffline } from '../offline.ts';
import { backupLater, notBackedUp, saveDraft, saveRecipe, useDrawer } from '../store/drawer.ts';
import { Face } from '../ui/common.tsx';
import { Icon, Mark } from '../ui/icons.tsx';
import { go } from '../ui/route.ts';
import { AddSheet, addFromPhotos, PhotoInput } from './Add.tsx';
import { Tabs } from './Tabs.tsx';

function Card({ recipe }: { recipe: Recipe }) {
  const facts = [recipe.time, recipe.from].filter(Boolean).join(' · ');
  return (
    <li>
      <a className="card" href={`#/recipe/${recipe.id}`} onClick={(e) => (e.preventDefault(), go(`recipe/${recipe.id}`))}>
        <Face recipe={recipe} />
        <span className="card-words">
          <span className="card-title">{recipe.title}</span>
          {facts && <span className="card-facts">{facts}</span>}
        </span>
        {recipe.favorite && (
          <span className="card-heart" title="Favorite">
            <Icon name="heart" filled />
          </span>
        )}
      </a>
    </li>
  );
}

// What was typed and chosen stays while a recipe is open.
let remembered: { text: string; kind?: Kind; favorites: boolean; quick: boolean; order: Order } = { text: '', favorites: false, quick: false, order: 'new' };

export function Home() {
  const s = useDrawer();
  const { update } = useOffline();
  const [filter, setFilter] = useState(remembered);
  const [adding, setAdding] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const change = (patch: Partial<typeof filter>) => {
    remembered = { ...filter, ...patch };
    setFilter(remembered);
  };
  const text = useDeferredValue(filter.text);
  const shown = useMemo(() => findRecipes(s.recipes, { text, favorites: filter.favorites, quick: filter.quick, ...(filter.kind ? { kind: filter.kind } : {}) }, filter.order), [s.recipes, text, filter]);
  const kinds = KINDS.filter((k) => s.recipes.some((r) => r.kind === k));
  const waiting = notBackedUp(s);
  const remind = waiting >= 3 && openedAt - s.laterAt > 7 * 86_400_000;
  const filtered = Boolean(filter.text.trim() || filter.kind || filter.favorites || filter.quick);

  return (
    <>
      <header className="top">
        <div className="brand">
          <Mark />
          <h1>Recipe Drawer</h1>
        </div>
        <a className="round" href="#/backup" onClick={(e) => (e.preventDefault(), go('backup'))} aria-label="Backup and help">
          <Icon name="box" />
        </a>
      </header>

      <main className="page">
        {s.broken && (
          <div className="note note-alarm" role="alert">
            <b>This browser isn’t keeping anything.</b>
            <p>Recipes you add now are gone when you close it. A private window does this, and so do some privacy browsers. Open this page in Chrome or Safari to keep them.</p>
          </div>
        )}
        {update && (
          <div className="note">
            <p>A newer version of Recipe Drawer is ready.</p>
            <button className="small" onClick={update}>
              Use it now
            </button>
          </div>
        )}
        {s.draft && (
          <div className="note">
            <p>
              {s.draft.isNew ? 'You started a recipe' : 'You have unsaved changes'}
              {s.draft.recipe.title.trim() ? <b>: {s.draft.recipe.title}</b> : ''}
            </p>
            <div className="row">
              <button className="small" onClick={() => go(s.draft!.isNew ? 'new' : `edit/${s.draft!.recipe.id}`)}>
                Keep going
              </button>
              <button className="small quiet" onClick={() => void saveDraft(null)}>
                Throw it away
              </button>
            </div>
          </div>
        )}

        {s.ready && s.recipes.length === 0 ? (
          <section className="empty">
            <div className="empty-cards" aria-hidden="true">
              <i data-kind="Dessert" />
              <i data-kind="Soup" />
              <i data-kind="Bread" />
            </div>
            <h2>Nothing in the drawer yet</h2>
            <p>Photograph a recipe card or a cookbook page. The words are read for you, and the photo is kept with them.</p>
            <PhotoInput camera className="button button-main" onFiles={(f) => void addFromPhotos(f)}>
              <Icon name="camera" />
              Take a photo of a recipe
            </PhotoInput>
            <button className="button" onClick={() => setAdding(true)}>
              Add one another way
            </button>
            <div className="empty-more">
              <button
                className="text"
                onClick={async () => {
                  for (const r of exampleRecipes()) await saveRecipe(r);
                }}
              >
                Look around with three examples
              </button>
              <button className="text" onClick={() => go('backup')}>
                Bring back a backup
              </button>
            </div>
          </section>
        ) : (
          s.ready && (
            <>
              <div className="find">
                <label className="search">
                  <Icon name="search" />
                  <input type="search" value={filter.text} onChange={(e) => change({ text: e.target.value })} placeholder="Name or ingredients" aria-label="Find a recipe by name or ingredients" enterKeyHint="search" autoComplete="off" />
                </label>
                <div className="chips" role="group" aria-label="Show only">
                  <button aria-pressed={filter.favorites} onClick={() => change({ favorites: !filter.favorites })}>
                    <Icon name="heart" filled={filter.favorites} /> Favorites
                  </button>
                  {s.recipes.some((r) => (minutesOf(r.time) ?? 99) <= 30) && (
                    <button aria-pressed={filter.quick} onClick={() => change({ quick: !filter.quick })}>
                      <Icon name="clock" /> 30 min or less
                    </button>
                  )}
                  {kinds.map((k) => (
                    <button
                      key={k}
                      aria-pressed={filter.kind === k}
                      onClick={() => {
                        const { kind, ...rest } = filter;
                        remembered = kind === k ? rest : { ...rest, kind: k };
                        setFilter(remembered);
                      }}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>

              {remind && !filtered && (
                <div className="note">
                  <p>
                    <b>{waiting} recipes aren’t backed up.</b> They are only on this device{isDuck() ? ', and DuckDuckGo’s flame button would erase them' : ''}.
                  </p>
                  <div className="row">
                    <button className="small" onClick={() => go('backup')}>
                      Save a backup
                    </button>
                    <button className="small quiet" onClick={() => void backupLater()}>
                      Later
                    </button>
                  </div>
                </div>
              )}

              <div className="count">
                <span role="status">{shown.length === 1 ? '1 recipe' : `${shown.length} recipes`}</span>
                {s.recipes.length > 2 && (
                  <label>
                    <span className="hidden">Order</span>
                    <select value={filter.order} onChange={(e) => change({ order: e.target.value as Order })}>
                      <option value="new">Newest first</option>
                      <option value="name">A to Z</option>
                      <option value="made">Made most</option>
                    </select>
                  </label>
                )}
              </div>
              {shown.length ? (
                <ul className="cards">
                  {shown.map((r) => (
                    <Card key={r.id} recipe={r} />
                  ))}
                </ul>
              ) : (
                <div className="none">
                  <p>No recipe has all of that.</p>
                  <button
                    className="small"
                    onClick={() => {
                      remembered = { text: '', favorites: false, quick: false, order: filter.order };
                      setFilter(remembered);
                    }}
                  >
                    Show all recipes
                  </button>
                </div>
              )}
              <p className="where">
                Kept on this device only.{' '}
                <a href="#/backup" onClick={(e) => (e.preventDefault(), go('backup'))}>
                  Backup
                </a>
              </p>
            </>
          )
        )}
      </main>
      <Tabs at="home" onAdd={() => setAdding(true)} />
      {adding && <AddSheet onClose={() => setAdding(false)} />}
    </>
  );
}
