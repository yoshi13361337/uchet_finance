import { GearSix, SquaresFour, CloudArrowUp, Info } from '@phosphor-icons/react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { money, periodLabel, periodOf, today } from '../format';
import { ACCOUNT_ICONS, catIcon } from '../icons';
import { byTopCategory, opsIn, sortOps, totals } from '../stats';
import { IconSquare, ProgressBar } from '../ui';
import { OpRow } from '../OpRow';

export function Home() {
  const { accounts, operations, balances, total, settings, catById } = useStore();
  const { push, setTab, setOpsFilter, openSheet } = useNav();
  const t = today();
  const period = periodOf(t, settings.monthStart);
  const monthOps = opsIn(operations, period, settings.monthStart);
  const tot = totals(monthOps);
  const active = accounts.filter((a) => !a.archived).sort((a, b) => a.order - b.order);
  const recent = sortOps(operations.filter((o) => o.date <= t)).slice(0, 5);

  const needBackup = operations.length >= 10 && (!settings.lastBackup || Date.now() - settings.lastBackup > 14 * 864e5);
  const fresh = operations.length === 0;

  const blocks = settings.homeBlocks.map((b) => {
    if (b === 'accounts') {
      return (
        <div key={b} className="grid3">
          {active.map((a) => (
            <button
              key={a.id}
              className="tile btn-tile"
              onClick={() => { setOpsFilter({ accountId: a.id }); setTab('ops'); }}
              aria-label={`${a.name}: ${money(balances.get(a.id) || 0)}. Показать операции`}
              style={{ gap: 12 }}
            >
              <IconSquare icon={ACCOUNT_ICONS[a.type]} color={a.color} size={32} />
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span className="tile-label" style={{ fontSize: 12 }}>{a.name}</span>
                <span className="tile-value" style={{ fontSize: 16 }}>{money(balances.get(a.id) || 0, { cents: false })}</span>
              </span>
            </button>
          ))}
        </div>
      );
    }
    if (b === 'month') {
      const res = tot.income - tot.expense;
      return (
        <button key={b} className="card" onClick={() => setTab('analytics')} style={{ border: 'none', textAlign: 'left', color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', width: '100%' }}>
            <span style={{ fontSize: 17, fontWeight: 700 }}>{periodLabel(period, false)}</span>
            <span style={{ fontSize: 15, color: 'var(--accent)' }}>Аналитика</span>
          </span>
          <span className="grid3" style={{ width: '100%' }}>
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><span className="tile-label">Доходы</span><span className="tile-value" style={{ color: 'var(--income)' }}>{money(tot.income, { cents: false })}</span></span>
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><span className="tile-label">Расходы</span><span className="tile-value">{money(tot.expense, { cents: false })}</span></span>
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><span className="tile-label">Итог</span><span className="tile-value" style={{ color: res >= 0 ? 'var(--income)' : 'var(--text)' }}>{money(res, { sign: true, cents: false })}</span></span>
          </span>
        </button>
      );
    }
    if (b === 'categories') {
      const m = [...byTopCategory(monthOps, 'expense', catById).entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
      const max = m[0]?.[1] || 1;
      return (
        <section key={b} className="section">
          <div className="section-head"><h2>Куда уходят деньги</h2></div>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {m.length === 0 && <span style={{ color: 'var(--text2)', fontSize: 15 }}>В этом месяце расходов пока нет</span>}
            {m.map(([id, v]) => {
              const c = catById.get(id);
              return (
                <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <IconSquare icon={catIcon(c?.icon)} color={c?.color || '#8E8E93'} size={30} />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}><span>{c?.name || 'Без категории'}</span><strong style={{ fontWeight: 600 }}>{money(v, { cents: false })}</strong></div>
                    <ProgressBar value={v / max} color={c?.color} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      );
    }
    return (
      <section key={b} className="section">
        <div className="section-head"><h2>Последние операции</h2><button className="link-btn" onClick={() => { setOpsFilter({}); setTab('ops'); }}>Все</button></div>
        {recent.length ? <div className="list">{recent.map((o) => <OpRow key={o.id} op={o} />)}</div> : <div className="card empty">Здесь появятся твои операции</div>}
      </section>
    );
  });

  return (
    <main className="screen">
      <div className="navbar" style={{ justifyContent: 'flex-end' }}>
        <button className="nav-btn" aria-label="Настроить главную" onClick={() => push({ name: 'homeEdit' })}><SquaresFour size={24} weight="fill" /></button>
        <button className="nav-btn" aria-label="Настройки" onClick={() => push({ name: 'settings' })}><GearSix size={25} weight="fill" /></button>
      </div>
      <h1 className="large-title">Главная</h1>
      <div className="subtitle">Всего на счетах <strong>{money(total, { cents: false })}</strong></div>

      {fresh && (
        <div className="banner">
          <IconSquare icon={Info} color="#007AFF" />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <strong style={{ fontWeight: 600 }}>С чего начать</strong>
            <span style={{ fontSize: 14, color: 'var(--text2)' }}>Укажи текущие остатки на счетах, а потом записывай траты кнопкой «+».</span>
            <span style={{ display: 'flex', gap: 16 }}>
              <button className="link-btn" onClick={() => push({ name: 'accounts' })}>Указать остатки</button>
              <button className="link-btn" onClick={() => openSheet({ kind: 'op' })}>Добавить трату</button>
            </span>
          </div>
        </div>
      )}

      {needBackup && (
        <button className="banner" onClick={() => push({ name: 'backup' })} style={{ border: 'none', textAlign: 'left', color: 'var(--text)' }}>
          <IconSquare icon={CloudArrowUp} color="#E86A00" />
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <strong style={{ fontWeight: 600 }}>Пора сделать резервную копию</strong>
            <span style={{ fontSize: 14, color: 'var(--text2)' }}>Данные хранятся только на этом телефоне. Сохрани копию в «Файлы» или iCloud Drive.</span>
          </span>
        </button>
      )}

      {blocks}
    </main>
  );
}
