import { useRef, useState } from 'react';
import { scaleLine } from '../core/amounts.ts';
import { usedIn } from '../core/search.ts';
import { timesIn } from '../core/timers.ts';
import { isHeading, linesOf } from '../core/types.ts';
import { saveRecipe, useDrawer } from '../store/drawer.ts';
import { dayOf, Ingredient, Photo, Sheet, TopBar, useScreenOn } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';
import { go, goBack } from '../ui/route.ts';
import { startTimer } from '../ui/timers.ts';
import { showToast } from '../ui/toast.ts';

/** A step with its times as buttons. */
function StepText({ step, recipe }: { step: string; recipe: string }) {
  const parts = [];
  let at = 0;
  for (const t of timesIn(step)) {
    parts.push(step.slice(at, t.at));
    parts.push(
      <button
        key={t.at}
        className="time"
        onClick={() => {
          startTimer(t.text, t.seconds, recipe);
          showToast(`Timer started: ${t.text}`);
        }}
        aria-label={`Start a timer for ${t.text}`}
      >
        <Icon name="timer" />
        {t.text}
      </button>
    );
    at = t.at + t.text.length;
  }
  parts.push(step.slice(at));
  return <p className="cook-step">{parts}</p>;
}

export function Cook({ id, by }: { id: string; by: number }) {
  const { recipes, ready } = useDrawer();
  const recipe = recipes.find((r) => r.id === id);
  const [at, setAt] = useState(0);
  const [listing, setListing] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  useScreenOn(Boolean(recipe));
  if (!recipe) {
    return (
      <>
        <TopBar title="Cooking" />
        <main className="page">{ready && <p className="none">This recipe isn’t in the drawer any more.</p>}</main>
      </>
    );
  }
  const steps = linesOf(recipe.steps);
  const things = linesOf(recipe.ingredients).map((t) => (isHeading(t) ? t : scaleLine(t, by)));
  const last = Math.max(0, steps.length - 1);
  const step = steps[at];
  const now = step ? usedIn(step, things.join('\n')) : [];
  const move = (to: number) => {
    setAt(Math.max(0, Math.min(last, to)));
    window.scrollTo(0, 0);
  };
  const done = () => {
    const made = [...recipe.made, dayOf(new Date())];
    void saveRecipe({ ...recipe, made });
    goBack(`recipe/${id}`);
    showToast(made.length === 1 ? 'Marked as made. Enjoy it!' : `Made ${made.length} times now. Enjoy it!`, { label: 'Undo', run: () => void saveRecipe(recipe) });
  };

  return (
    <div className="cook">
      <TopBar title={recipe.title} back={`recipe/${id}`}>
        {things.length > 0 && (
          <button className="small" onClick={() => setListing(true)}>
            Ingredients
          </button>
        )}
      </TopBar>
      <main
        className="page cook-page"
        onTouchStart={(e) => (touch.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY })}
        onTouchEnd={(e) => {
          const from = touch.current;
          touch.current = null;
          if (!from || !steps.length) return;
          const dx = e.changedTouches[0]!.clientX - from.x;
          const dy = e.changedTouches[0]!.clientY - from.y;
          if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) move(at + (dx < 0 ? 1 : -1));
        }}
      >
        {step ? (
          <>
            <div className="cook-progress" aria-hidden="true">
              {steps.map((_, i) => (
                <i key={i} className={i <= at ? 'is-done' : ''} />
              ))}
            </div>
            <p className="cook-count" role="status">
              Step {at + 1} of {steps.length}
            </p>
            <StepText step={step} recipe={recipe.title} />
            {now.length > 0 && (
              <ul className="cook-things" aria-label="For this step">
                {now.map((t) => (
                  <li key={t}>
                    <Ingredient line={t} />
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <div className="pages-full">
            {recipe.pages.map((p) => (
              <Photo key={p} id={p} alt={`Photo of ${recipe.title}`} />
            ))}
            {!recipe.pages.length && <p className="none">This recipe has no steps yet.</p>}
          </div>
        )}
      </main>
      <div className="dock dock-two">
        {steps.length > 1 && (
          <button className="button" disabled={at === 0} onClick={() => move(at - 1)}>
            <Icon name="back" />
            Back
          </button>
        )}
        {at < last ? (
          <button className="button button-main" onClick={() => move(at + 1)}>
            Next step
            <Icon name="next" />
          </button>
        ) : step || recipe.pages.length ? (
          <button className="button button-main" onClick={done}>
            <Icon name="check" />I made it
          </button>
        ) : (
          <button className="button button-main" onClick={() => go(`edit/${id}`)}>
            Add the steps
          </button>
        )}
      </div>
      {listing && (
        <Sheet title="Ingredients" onClose={() => setListing(false)}>
          <ul className="cook-things cook-all">
            {things.map((t, i) => (
              <li key={i} className={isHeading(t) ? 'thing-head' : ''}>
                {isHeading(t) ? t.slice(0, -1) : <Ingredient line={t} />}
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </div>
  );
}
