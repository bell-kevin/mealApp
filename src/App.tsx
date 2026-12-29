import { useEffect } from 'react';
import { stopReading } from './store/reading.ts';
import { BackupScreen } from './screens/Backup.tsx';
import { Cook } from './screens/Cook.tsx';
import { Edit } from './screens/Edit.tsx';
import { Home } from './screens/Home.tsx';
import { Get, Shared } from './screens/Incoming.tsx';
import { Paste } from './screens/Paste.tsx';
import { ReadPhoto } from './screens/ReadPhoto.tsx';
import { RecipeScreen } from './screens/RecipeScreen.tsx';
import { Shopping } from './screens/Shopping.tsx';
import { TimerStrip, Toasts } from './ui/common.tsx';
import { type Route, useRoute } from './ui/route.ts';

function Screen({ route }: { route: Route }) {
  switch (route.screen) {
    case 'recipe':
      return <RecipeScreen key={route.id} id={route.id} />;
    case 'cook':
      return <Cook key={route.id} id={route.id} by={route.by} />;
    case 'edit':
      return <Edit key={route.id} id={route.id} />;
    case 'new':
      return <Edit key="new" />;
    case 'paste':
      return <Paste />;
    case 'photo':
      return <ReadPhoto />;
    case 'shopping':
      return <Shopping />;
    case 'backup':
      return <BackupScreen />;
    case 'shared':
      return <Shared />;
    case 'get':
      return <Get key={route.data} data={route.data} />;
    default:
      return <Home />;
  }
}

export function App() {
  const route = useRoute();
  const where = 'id' in route ? `${route.screen}/${route.id}` : route.screen;
  useEffect(() => {
    window.scrollTo(0, 0);
    if (where !== 'photo') stopReading();
  }, [where]);
  return (
    <>
      <TimerStrip />
      <Screen route={route} />
      <Toasts />
    </>
  );
}
