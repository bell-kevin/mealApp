import { useId } from 'react';
import { MEGABYTES } from '../reader/index.ts';
import { useDrawer } from '../store/drawer.ts';
import { type Check, correct, finish, goOn, keepPhotoOnly, readPages, startFromPhotos, useReading } from '../store/reading.ts';
import { Photo, TopBar } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';
import { PhotoInput } from './Add.tsx';

function CheckLine({ check, at }: { check: Check; at: number }) {
  const id = useId();
  const long = check.field === 'steps';
  return (
    <li className="check">
      <div className="strips">
        {check.strips.map((s) => (
          <img key={s} src={s} alt="This line in your photo" />
        ))}
      </div>
      <label className="hidden" htmlFor={id}>
        {check.field === 'title' ? 'Name' : check.field === 'steps' ? 'Step' : 'Ingredient'} as it was read
      </label>
      {long ? <textarea id={id} rows={Math.ceil(check.text.length / 34)} value={check.text} onChange={(e) => correct(at, e.target.value)} /> : <input id={id} type="text" value={check.text} onChange={(e) => correct(at, e.target.value)} autoComplete="off" />}
    </li>
  );
}

function Bar({ done, label }: { done: number; label: string }) {
  return (
    <div className="progress">
      <progress value={done} max={1} aria-label={label} />
      <p role="status">{label}</p>
    </div>
  );
}

export function ReadPhoto() {
  const r = useReading();
  const { draft } = useDrawer();
  const pages = r.pages.length ? r.pages : (draft?.recipe.pages ?? []);
  const amounts = r.checks.filter((c) => c.amount).length;
  const photo = pages[r.page] ?? pages[0];
  const busy = r.phase === 'adding' || r.phase === 'loading' || r.phase === 'reading';

  return (
    <div>
      <TopBar title={r.phase === 'check' ? 'Compare with your photo' : 'Photo of a recipe'} />
      <main className="page read">
        {r.phase !== 'check' && photo && (
          <div className={`read-photo${busy ? ' is-busy' : ''}`}>
            <Photo id={photo} alt="Your photo of the recipe" />
          </div>
        )}

        {r.phase === 'idle' && (
          <div className="center">
            {pages.length ? (
              <button className="button button-main" onClick={() => void readPages(pages)}>
                Read the words
              </button>
            ) : (
              <PhotoInput camera className="button button-main" onFiles={(f) => f?.length && void startFromPhotos([...f])}>
                <Icon name="camera" />
                Take a photo of a recipe
              </PhotoInput>
            )}
          </div>
        )}
        {r.phase === 'adding' && <Bar done={0.02} label="Saving the photo" />}
        {r.phase === 'ask' && (
          <div className="center">
            <h2>Read the words, too?</h2>
            <p>
              Then you can search them, change the batch size and cook step by step. Your phone does the reading itself, and your photo is never sent anywhere. It first downloads its reader, once: about {MEGABYTES} MB, so Wi-Fi is best.
            </p>
            <button className="button button-main" onClick={() => void goOn()}>
              Read the words
            </button>
            <button className="button" onClick={() => void keepPhotoOnly()}>
              Just keep the photo
            </button>
          </div>
        )}
        {r.phase === 'loading' && <Bar done={r.done} label={r.done > 0 && r.done < 0.99 ? `Getting the reader, ${Math.round(r.done * MEGABYTES)} of ${MEGABYTES} MB` : 'Getting the reader ready'} />}
        {r.phase === 'reading' && <Bar done={r.done} label={pages.length > 1 ? `Reading photo ${r.page + 1} of ${pages.length}` : 'Reading your photo'} />}
        {busy && r.phase !== 'adding' && (
          <button
            className="text"
            onClick={() => {
              void keepPhotoOnly();
            }}
          >
            Skip this and keep only the photo
          </button>
        )}

        {r.phase === 'check' && (
          <>
            <p>
              {amounts > 0 ? 'Fractions are small and easy to misread, so please compare ' : 'Most of it read clearly. Please compare '}
              {r.checks.length === 1 ? 'this line with your photo.' : `these ${r.checks.length} lines with your photo.`} Tap a line to correct it.
            </p>
            <ul className="checks">
              {r.checks.map((c, i) => (
                <CheckLine key={i} check={c} at={i} />
              ))}
            </ul>
          </>
        )}
        {r.phase === 'hard' && (
          <div className="center">
            <h2>This one is hard to read</h2>
            <p>Old cursive and faint writing often are. Your photo is safe, and it can be the recipe just as it is.</p>
            <button className="button button-main" onClick={() => void keepPhotoOnly()}>
              Keep the photo as the recipe
            </button>
            <button className="button" onClick={() => void finish()}>
              Show me what it read
            </button>
            <p className="aside">Your phone may read handwriting better. In Google Lens, or in Photos on an iPhone, select the words in the picture and copy them. Then use Paste a recipe here.</p>
          </div>
        )}
        {r.phase === 'failed' && (
          <div className="center" role="alert">
            {r.problem === 'photo' ? (
              <>
                <h2>That file didn’t open as a photo</h2>
                <p>Take a new one, or choose a JPEG or PNG picture.</p>
                <PhotoInput className="button button-main" onFiles={(f) => f?.length && void startFromPhotos([...f])}>
                  Choose another
                </PhotoInput>
              </>
            ) : (
              <>
                <h2>The words couldn’t be read right now</h2>
                <p>The reader needs a connection the first time. Your photo is safe either way.</p>
                <button className="button button-main" onClick={() => void goOn()}>
                  Try again
                </button>
                <button className="button" onClick={() => void keepPhotoOnly()}>
                  Just keep the photo
                </button>
              </>
            )}
          </div>
        )}
      </main>
      {r.phase === 'check' && (
        <div className="dock">
          <button className="button button-main" onClick={() => void finish()}>
            Looks right
          </button>
        </div>
      )}
    </div>
  );
}


