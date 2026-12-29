import { useState } from 'react';
import { listAsText, type ShoppingItem } from '../core/shopping.ts';
import { addShopping, setShopping, useDrawer } from '../store/drawer.ts';
import { Ingredient } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';
import { showToast } from '../ui/toast.ts';
import { AddSheet } from './Add.tsx';
import { Tabs } from './Tabs.tsx';

export function Shopping() {
  const { shopping } = useDrawer();
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const open = shopping.filter((i) => !i.done);
  const done = shopping.filter((i) => i.done);
  const row = (i: ShoppingItem) => (
    <li key={i.id}>
      <label className="thing">
        <input type="checkbox" checked={i.done} onChange={() => void setShopping(shopping.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x)))} />
        <span>
          <Ingredient line={i.text} />
          {i.recipes.length > 0 && <small>{i.recipes.join(', ')}</small>}
        </span>
      </label>
    </li>
  );
  const send = async () => {
    const list = listAsText(shopping);
    try {
      if (navigator.share) return await navigator.share({ title: 'Shopping list', text: list });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(list);
      showToast('List copied');
    } catch {
      showToast('This browser didn’t allow copying.');
    }
  };
  return (
    <>
      <header className="top">
        <h1 className="top-title">Shopping list</h1>
        {open.length > 0 && (
          <button className="round" onClick={() => void send()} aria-label="Share the list">
            <Icon name="share" />
          </button>
        )}
      </header>
      <main className="page">
        <form
          className="add-line"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            void addShopping([text.trim()], '');
            setText('');
          }}
        >
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add something" aria-label="Add something to buy" enterKeyHint="done" autoComplete="off" />
          <button className="round round-main" aria-label="Add">
            <Icon name="plus" />
          </button>
        </form>
        {shopping.length === 0 && (
          <div className="none">
            <p>Nothing to buy. Open a recipe and tap Add to shopping list, or type something above.</p>
          </div>
        )}
        {open.length > 0 && <ul className="shop">{open.map(row)}</ul>}
        {done.length > 0 && (
          <>
            <div className="count">
              <span>In the cart</span>
              <button
                className="small quiet"
                onClick={() => {
                  void setShopping(open);
                  showToast(`${done.length} cleared`, { label: 'Undo', run: () => void setShopping(shopping) });
                }}
              >
                Clear these
              </button>
            </div>
            <ul className="shop is-done">{done.map(row)}</ul>
          </>
        )}
      </main>
      <Tabs at="shopping" onAdd={() => setAdding(true)} />
      {adding && <AddSheet onClose={() => setAdding(false)} />}
    </>
  );
}
