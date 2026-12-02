import { Check, ArrowUp, ArrowDown } from '@phosphor-icons/react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { ACCENTS, HOME_BLOCKS, type HomeBlock } from '../model';
import { NavBar, Section } from '../ui';

export function Appearance() {
  const { settings, updateSettings } = useStore();
  const { pop } = useNav();
  const themes: { id: 'light' | 'dark' | 'system'; label: string; bg: string; card: string; fg: string }[] = [
    { id: 'light', label: 'Светлая', bg: '#F2F2F7', card: '#FFFFFF', fg: '#1C1C1E' },
    { id: 'dark', label: 'Тёмная', bg: '#000000', card: '#1C1C1E', fg: '#F2F2F7' },
    { id: 'system', label: 'Как в iOS', bg: 'linear-gradient(90deg, #F2F2F7 50%, #000000 50%)', card: 'linear-gradient(90deg, #FFFFFF 50%, #1C1C1E 50%)', fg: '#8E8E93' },
  ];
  return (
    <main className="screen no-tabbar">
      <NavBar back={{ label: 'Настройки', onClick: pop }} />
      <h1 className="large-title">Оформление</h1>

      <section className="section">
        <h2 className="section-title"><span>Тема</span></h2>
        <div className="card" role="radiogroup" aria-label="Тема" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
          {themes.map((t) => {
            const on = settings.theme === t.id;
            return (
              <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => updateSettings({ theme: t.id })}
                style={{ border: 'none', background: 'transparent', padding: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, color: 'var(--text)', fontSize: 15 }}>
                <span style={{ width: 70, height: 132, borderRadius: 14, background: t.bg, border: '1px solid var(--sep)', padding: '10px 8px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ height: 8, width: 36, borderRadius: 4, background: t.fg }} />
                  <span style={{ height: 26, borderRadius: 6, background: t.card }} />
                  <span style={{ height: 18, borderRadius: 6, background: t.card }} />
                  <span style={{ height: 18, borderRadius: 6, background: t.card }} />
                </span>
                {t.label}
                <span style={{ width: 22, height: 22, borderRadius: 11, background: on ? 'var(--accent)' : 'transparent', border: on ? 'none' : '1.5px solid var(--chev)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {on && <Check size={12} weight="bold" />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="section">
        <h2 className="section-title"><span>Акцентный цвет</span></h2>
        <div className="card" role="radiogroup" aria-label="Акцентный цвет" style={{ display: 'flex', justifyContent: 'space-between' }}>
          {ACCENTS.map((a) => {
            const on = settings.accent === a.name;
            return (
              <button key={a.name} type="button" role="radio" aria-checked={on} aria-label={a.name} className="swatch" onClick={() => updateSettings({ accent: a.name })} style={{ background: a.light }}>
                {on && <Check size={16} weight="bold" />}
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}

export function HomeEdit() {
  const { settings, updateSettings } = useStore();
  const { pop } = useNav();
  const on = settings.homeBlocks;
  const off = HOME_BLOCKS.map((b) => b.id).filter((id) => !on.includes(id));
  const name = (id: HomeBlock) => HOME_BLOCKS.find((b) => b.id === id)!.name;
  const set = (blocks: HomeBlock[]) => updateSettings({ homeBlocks: blocks });
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= on.length) return;
    const n = [...on];
    [n[i], n[j]] = [n[j], n[i]];
    set(n);
  };
  return (
    <main className="screen no-tabbar">
      <NavBar back={{ label: 'Назад', onClick: pop }} />
      <h1 className="large-title">Главная</h1>
      <div className="subtitle">Какие блоки показывать и в каком порядке</div>

      <Section title="На главной">
        {on.map((id, i) => (
          <div key={id} className="row">
            <button type="button" aria-label={`Убрать: ${name(id)}`} onClick={() => set(on.filter((x) => x !== id))}
              style={{ width: 24, height: 24, borderRadius: 12, border: 'none', background: '#FF3B30', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, flex: 'none' }}>
              <span style={{ width: 11, height: 2.5, borderRadius: 2, background: '#FFFFFF' }} />
            </button>
            <span className="row-body">
              <span className="row-text"><span className="row-title">{name(id)}</span></span>
              <button type="button" className="nav-btn" aria-label={`Выше: ${name(id)}`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={18} weight="bold" /></button>
              <button type="button" className="nav-btn" aria-label={`Ниже: ${name(id)}`} disabled={i === on.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} weight="bold" /></button>
            </span>
          </div>
        ))}
        {on.length === 0 && <div className="row"><span className="row-body"><span className="row-sub">Ничего не выбрано</span></span></div>}
      </Section>

      {off.length > 0 && (
        <Section title="Можно добавить">
          {off.map((id) => (
            <div key={id} className="row">
              <button type="button" aria-label={`Добавить: ${name(id)}`} onClick={() => set([...on, id])}
                style={{ width: 24, height: 24, borderRadius: 12, border: 'none', background: '#2A9D48', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, flex: 'none', fontSize: 18, lineHeight: 1 }}>
                +
              </button>
              <span className="row-body"><span className="row-text"><span className="row-title">{name(id)}</span></span></span>
            </div>
          ))}
        </Section>
      )}
    </main>
  );
}
