import { type ReactNode, useEffect, useState } from 'react';
import { makeBackup, readBackup } from '../core/backup.ts';
import type { Photo } from '../core/types.ts';
import { isApple, isDuck, isInstalled, useOffline } from '../offline.ts';
import { getPhoto } from '../store/db.ts';
import { notBackedUp, noteBackup, restore, useDrawer } from '../store/drawer.ts';
import { dayOf, TopBar } from '../ui/common.tsx';
import { Icon, type IconName } from '../ui/icons.tsx';
import { showToast } from '../ui/toast.ts';

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function Part({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <section className="part">
      <h2>
        <Icon name={icon} />
        {title}
      </h2>
      {children}
    </section>
  );
}

export function BackupScreen() {
  const s = useDrawer();
  const { install } = useOffline();
  const [working, setWorking] = useState<'saving' | 'opening' | null>(null);
  const [result, setResult] = useState<{ good: boolean; text: string } | null>(null);
  const [promised, setPromised] = useState<boolean | null>(null);
  const count = s.recipes.length;
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPromised, () => undefined);
  }, [count]);
  const photoIds = [...new Set(s.recipes.flatMap((r) => [...r.pages, ...(r.dish ? [r.dish] : [])]))];
  const waiting = notBackedUp(s);

  const save = async () => {
    setWorking('saving');
    try {
      const photos: Photo[] = [];
      for (const id of photoIds) {
        const p = await getPhoto(id);
        if (p) photos.push(p);
      }
      const zip = new Blob((await makeBackup(s.recipes, photos)) as BlobPart[], { type: 'application/zip' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(zip);
      a.download = `Recipe Drawer ${dayOf(new Date())}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      await noteBackup();
      setResult({ good: true, text: `Your backup is in this device’s downloads as “${a.download}”. Copy it somewhere else too, such as your cloud drive or an email to yourself.` });
    } catch {
      setResult({ good: false, text: 'The backup couldn’t be made. The device may be out of space.' });
    }
    setWorking(null);
  };

  const open = async (file: File | undefined) => {
    if (!file) return;
    setWorking('opening');
    setResult(null);
    try {
      const backup = await readBackup(new Uint8Array(await file.arrayBuffer()));
      if (!backup) setResult({ good: false, text: 'That file isn’t a Recipe Drawer backup, or it’s damaged. Nothing was changed.' });
      else {
        const m = await restore(backup);
        const parts = [m.added && `${n(m.added, 'recipe')} added`, m.updated && `${m.updated} updated`, m.same && `${m.same} already here`].filter(Boolean);
        setResult({ good: true, text: parts.length ? `${parts.join(', ')}.` : 'That backup has no recipes in it.' });
        showToast('Backup opened');
      }
    } catch {
      setResult({ good: false, text: 'The backup couldn’t be opened. The device may be out of space. Nothing was changed.' });
    }
    setWorking(null);
  };

  return (
    <>
      <TopBar title="Backup and help" />
      <main className="page parts">
        <Part icon="cards" title="Where your recipes are">
          <p>
            {count ? (
              <>
                <b>
                  {n(count, 'recipe')}
                  {photoIds.length ? ` and ${n(photoIds.length, 'photo')}` : ''}
                </b>{' '}
                on this device, in this browser. They are never sent anywhere, so nobody else has a copy.
              </>
            ) : (
              'Recipes are kept on this device, in this browser. They are never sent anywhere, so nobody else has a copy.'
            )}
          </p>
          <p>
            <b>Clearing this browser’s data deletes them.</b> {isDuck() && 'In DuckDuckGo, the flame button does that in one tap. Chrome is a safer home for them on this phone. '}A backup is what brings them back.
          </p>
          {promised === true && count > 0 && <p className="aside">This browser has agreed not to clear them by itself.</p>}
          {promised === false && count > 0 && <p className="aside">This browser hasn’t promised to keep them if the device runs low on space.{isInstalled() ? '' : ' Putting Recipe Drawer on your home screen usually helps.'}</p>}
        </Part>

        {result && (
          <div className={`note${result.good ? '' : ' note-alarm'}`} role="status">
            <p>{result.text}</p>
          </div>
        )}

        <Part icon="save" title="Save a backup">
          <p>One zip file with every recipe and photo.{s.lastBackup ? ` The last one was ${new Date(s.lastBackup.at).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}, with ${n(s.lastBackup.recipes, 'recipe')}.` : ''}</p>
          {s.lastBackup && waiting > 0 && <p>{n(waiting, 'recipe')} changed since then.</p>}
          <button className="button button-main" disabled={!count || working !== null} onClick={() => void save()}>
            {working === 'saving' ? 'Packing it up' : 'Save a backup'}
          </button>
        </Part>

        <Part icon="open" title="Open a backup">
          <p>Adds what is in the file to what is here. A recipe you changed more recently on this device stays as it is.</p>
          <label className={`button${working ? ' is-off' : ''}`}>
            <input type="file" accept=".zip,application/zip" disabled={working !== null} onChange={(e) => (void open(e.target.files?.[0]), (e.target.value = ''))} />
            {working === 'opening' ? 'Opening it' : 'Choose a backup file'}
          </label>
        </Part>

        <Part icon="phone" title="Move to another phone">
          <ol>
            <li>Save a backup here.</li>
            <li>Send the file to the other phone, by email, cloud drive or cable.</li>
            <li>Open this page there and choose the file under Open a backup.</li>
          </ol>
          <p className="aside">For a single recipe, open it and tap Share, then Send a link.</p>
        </Part>

        {!isInstalled() && (
          <Part icon="plus" title="Put it on your home screen">
            {install ? (
              <>
                <p>It opens like an app, works with no signal, and shows up when you share a photo or some text from another app.</p>
                <button className="button" onClick={() => void install()}>
                  Add to home screen
                </button>
              </>
            ) : (
              <p>{isApple() ? 'In Safari, tap Share, then Add to Home Screen. Recipes in Safari and in the home screen app are kept apart, so do this first or move them with a backup.' : 'In Chrome, open the menu and choose Add to home screen. It opens like an app and works with no signal.'}</p>
            )}
          </Part>
        )}

        <Part icon="heart" title="About">
          <p>
            Recipe Drawer is free and open source, with no account, no ads and no tracking. The code is on{' '}
            <a href="https://github.com/bell-kevin/recipe-drawer" target="_blank" rel="noreferrer">
              GitHub
            </a>{' '}
            under the AGPL. Photos are read on your device by{' '}
            <a href="https://github.com/PaddlePaddle/PaddleOCR" target="_blank" rel="noreferrer">
              PP-OCRv6
            </a>
            .
          </p>
          <p className="aside">
            Version {__VERSION__}.{' '}
            <a href="./credits.txt" target="_blank" rel="noreferrer">
              Credits and licenses
            </a>
          </p>
        </Part>
      </main>
    </>
  );
}
