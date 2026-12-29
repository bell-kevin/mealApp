import { useDrawer } from '../store/drawer.ts';
import { Icon } from '../ui/icons.tsx';
import { go } from '../ui/route.ts';

export function Tabs({ at, onAdd }: { at: 'home' | 'shopping'; onAdd: () => void }) {
  const { shopping } = useDrawer();
  const open = shopping.filter((i) => !i.done).length;
  return (
    <nav className="tabs" aria-label="Main">
      <button aria-current={at === 'home' ? 'page' : undefined} onClick={() => go('')}>
        <Icon name="cards" />
        Recipes
      </button>
      <button className="tabs-add" onClick={onAdd}>
        <span>
          <Icon name="plus" />
        </span>
        Add
      </button>
      <button aria-current={at === 'shopping' ? 'page' : undefined} onClick={() => go('shopping')}>
        <Icon name="basket" />
        Shopping
        {open > 0 && (
          <i className="badge" aria-label={`${open} to buy`}>
            {open}
          </i>
        )}
      </button>
    </nav>
  );
}
