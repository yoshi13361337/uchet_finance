import { useEffect, useState } from 'react';
import { House, Receipt, ChartPieSlice, ListChecks, Plus } from '@phosphor-icons/react';
import { StoreProvider, useStore } from './store';
import { NavProvider, useNav, type Route } from './nav';
import { ACCENTS } from './model';
import { Home } from './screens/Home';
import { Ops } from './screens/Ops';
import { Analytics } from './screens/Analytics';
import { OpSheet } from './screens/OpSheet';
import { Settings } from './screens/Settings';
import { Accounts, AccountEdit, AdjustSheet } from './screens/Accounts';
import { Categories, CategoryEdit } from './screens/Categories';
import { Appearance, HomeEdit } from './screens/Appearance';
import { Backup } from './screens/Backup';
import { PlanOverview, PlanList, PlanTag } from './screens/Plan';
import { PlanEdit, PlanDetail, PlanRecord, PlanSchedule } from './screens/PlanEntry';

function useResolvedTheme() {
  const { settings } = useStore();
  const [sysDark, setSysDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && sysDark);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    const a = ACCENTS.find((x) => x.name === settings.accent) || ACCENTS[0];
    root.style.setProperty('--accent', dark ? a.dark : a.light);
    root.style.setProperty('--accent-soft', (dark ? a.dark : a.light) + (dark ? '2E' : '1A'));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#F2F2F7');
  }, [dark, settings.accent]);
}

function TabBar() {
  const { tab, setTab, openSheet, stack } = useNav();
  const cur = stack.length ? null : tab;
  return (
    <nav className="tabbar" aria-label="Разделы">
      <div className="tabbar-inner">
        <button className="tab" aria-current={cur === 'home' ? 'page' : undefined} onClick={() => setTab('home')}>
          <House size={27} weight="fill" aria-hidden="true" />Главная
        </button>
        <button className="tab" aria-current={cur === 'ops' ? 'page' : undefined} onClick={() => setTab('ops')}>
          <Receipt size={27} weight="fill" aria-hidden="true" />Операции
        </button>
        <button className="tab-add" aria-label="Добавить операцию" onClick={() => openSheet({ kind: 'op' })}>
          <Plus size={26} weight="bold" aria-hidden="true" />
        </button>
        <button className="tab" aria-current={cur === 'analytics' ? 'page' : undefined} onClick={() => setTab('analytics')}>
          <ChartPieSlice size={27} weight="fill" aria-hidden="true" />Аналитика
        </button>
        <button className="tab" aria-current={cur === 'plan' ? 'page' : undefined} onClick={() => setTab('plan')}>
          <ListChecks size={27} weight="fill" aria-hidden="true" />План
        </button>
      </div>
    </nav>
  );
}

function RouteView({ r }: { r: Route }) {
  switch (r.name) {
    case 'settings': return <Settings />;
    case 'accounts': return <Accounts />;
    case 'account': return <AccountEdit id={r.id} />;
    case 'categories': return <Categories kind={r.kind} />;
    case 'category': return <CategoryEdit id={r.id} kind={r.kind} parentId={r.parentId ?? null} />;
    case 'appearance': return <Appearance />;
    case 'homeEdit': return <HomeEdit />;
    case 'backup': return <Backup />;
    case 'planSection': return <PlanList section={r.section} />;
    case 'planEdit': return <PlanEdit kind={r.kind} id={r.id} />;
    case 'planDetail': return <PlanDetail id={r.id} />;
    case 'planRecord': return <PlanRecord id={r.id} />;
    case 'planSchedule': return <PlanSchedule id={r.id} />;
    case 'planTag': return <PlanTag tag={r.tag} from={r.from} to={r.to} />;
  }
}

function Shell() {
  const { ready } = useStore();
  const { tab, stack, sheet, toast, hideToast } = useNav();
  useResolvedTheme();
  if (!ready) return null;
  const top = stack[stack.length - 1];
  return (
    <div className="app">
      {top ? <RouteView key={stack.length + JSON.stringify(top)} r={top} /> : tab === 'home' ? <Home /> : tab === 'ops' ? <Ops /> : tab === 'analytics' ? <Analytics /> : <PlanOverview />}
      {!top && <TabBar />}
      {sheet?.kind === 'op' && <OpSheet key={sheet.id || 'new'} id={sheet.id} type={sheet.type} accountId={sheet.accountId} date={sheet.date} />}
      {sheet?.kind === 'adjust' && <AdjustSheet accountId={sheet.accountId} />}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button onClick={() => { toast.undo!(); hideToast(); }}>Отменить</button>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <NavProvider>
        <Shell />
      </NavProvider>
    </StoreProvider>
  );
}
