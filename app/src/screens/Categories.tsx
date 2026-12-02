import { useState } from 'react';
import { Plus, ArrowUp, ArrowDown, Archive } from '@phosphor-icons/react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { type Category, type CatKind, SWATCHES, uid } from '../model';
import { CATEGORY_ICONS, catIcon } from '../icons';
import { IconSquare, NavBar, Row, Section } from '../ui';

export function Categories({ kind }: { kind: CatKind }) {
  const { categories } = useStore();
  const { pop, push } = useNav();
  const tops = categories.filter((c) => c.kind === kind && !c.parentId && !c.archived).sort((a, b) => a.order - b.order);
  const archived = categories.filter((c) => c.kind === kind && c.archived);
  const subsOf = (id: string) => categories.filter((c) => c.parentId === id && !c.archived).sort((a, b) => a.order - b.order);
  return (
    <main className="screen no-tabbar">
      <NavBar back={{ label: 'Настройки', onClick: pop }} right={<button className="nav-btn" aria-label="Добавить категорию" onClick={() => push({ name: 'category', kind })}><Plus size={22} weight="bold" /></button>} />
      <h1 className="large-title">{kind === 'expense' ? 'Категории расходов' : 'Категории доходов'}</h1>
      <Section footer="Нажми на категорию, чтобы изменить её, добавить подкатегории или поменять порядок.">
        {tops.map((c) => {
          const subs = subsOf(c.id);
          return (
            <Row key={c.id} icon={catIcon(c.icon)} color={c.color} title={c.name} sub={subs.length ? subs.map((s) => s.name).join(', ') : undefined} chevron onClick={() => push({ name: 'category', id: c.id, kind })} />
          );
        })}
        <Row className="action" icon={Plus} color="#8E8E93" title="Добавить категорию" onClick={() => push({ name: 'category', kind })} />
      </Section>
      {archived.length > 0 && (
        <Section title="Архив" footer="Категории в архиве не показываются при вводе, но старые операции с ними сохраняются.">
          {archived.map((c) => <Row key={c.id} icon={catIcon(c.icon)} color="#8E8E93" title={c.name} chevron onClick={() => push({ name: 'category', id: c.id, kind })} />)}
        </Section>
      )}
    </main>
  );
}

export function CategoryEdit({ id, kind, parentId }: { id?: string; kind: CatKind; parentId: string | null }) {
  const { categories, saveCategory, catById } = useStore();
  const { pop, push, showToast } = useNav();
  const existing = id ? catById.get(id) : undefined;
  const parent = existing?.parentId ? catById.get(existing.parentId) : parentId ? catById.get(parentId) : undefined;
  const isSub = !!parent;
  const [name, setName] = useState(existing?.name || '');
  const [icon, setIcon] = useState(existing?.icon || 'dots');
  const [color, setColor] = useState(existing?.color || SWATCHES[0]);
  const siblings = categories
    .filter((c) => c.kind === kind && !c.archived && (isSub ? c.parentId === parent!.id : !c.parentId))
    .sort((a, b) => a.order - b.order);
  const subs = existing && !isSub ? categories.filter((c) => c.parentId === existing.id && !c.archived).sort((a, b) => a.order - b.order) : [];
  const valid = name.trim().length > 0;

  const save = async () => {
    if (!valid) return;
    const c: Category = {
      id: existing?.id || uid(),
      name: name.trim(),
      kind,
      icon: isSub ? parent!.icon : icon,
      color: isSub ? parent!.color : color,
      parentId: isSub ? parent!.id : null,
      archived: existing?.archived || false,
      order: existing?.order ?? (siblings.length ? siblings[siblings.length - 1].order + 1 : 0),
    };
    await saveCategory(c);
    pop();
  };

  const move = async (dir: -1 | 1) => {
    if (!existing) return;
    const i = siblings.findIndex((s) => s.id === existing.id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= siblings.length) return;
    const a = siblings[i];
    const b = siblings[j];
    // переупорядочиваем всех соседей, чтобы порядок был однозначным
    const reordered = [...siblings];
    reordered[i] = b;
    reordered[j] = a;
    for (let k = 0; k < reordered.length; k++) {
      if (reordered[k].order !== k) await saveCategory({ ...reordered[k], order: k });
    }
  };

  const archive = async () => {
    if (!existing) return;
    await saveCategory({ ...existing, archived: !existing.archived });
    showToast({ text: existing.archived ? 'Категория возвращена' : 'Категория в архиве' });
    pop();
  };

  const pos = existing ? siblings.findIndex((s) => s.id === existing.id) : -1;
  const backLabel = isSub ? parent!.name : kind === 'expense' ? 'Расходы' : 'Доходы';

  return (
    <main className="screen no-tabbar">
      <NavBar back={{ label: backLabel, onClick: pop }} right={<button className="nav-btn strong" disabled={!valid} onClick={save}>Готово</button>} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, paddingTop: 4 }}>
        <IconSquare icon={catIcon(isSub ? parent!.icon : icon)} color={isSub ? parent!.color : color} size={64} />
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{name.trim() || (isSub ? 'Новая подкатегория' : 'Новая категория')}</h1>
        {isSub && <span style={{ fontSize: 15, color: 'var(--text2)' }}>подкатегория «{parent!.name}»</span>}
      </div>

      <div className="list">
        <div className="field">
          <label htmlFor="cat-name">Название</label>
          <input id="cat-name" placeholder={isSub ? 'Например, Кофейни' : 'Например, Спорт'} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      </div>

      {!isSub && (
        <>
          <section className="section">
            <h2 className="section-title"><span>Цвет</span></h2>
            <div className="card">
              <div className="swatches" role="radiogroup" aria-label="Цвет">
                {SWATCHES.map((c) => <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={c} className="swatch" style={{ background: c }} onClick={() => setColor(c)} />)}
              </div>
            </div>
          </section>
          <section className="section">
            <h2 className="section-title"><span>Иконка</span></h2>
            <div className="card">
              <div className="icon-pick" role="radiogroup" aria-label="Иконка">
                {Object.entries(CATEGORY_ICONS).map(([k, I]) => (
                  <button key={k} type="button" role="radio" aria-checked={k === icon} aria-label={k} onClick={() => setIcon(k)}>
                    <I size={24} weight="fill" />
                  </button>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {existing && !isSub && !existing.archived && (
        <Section title="Подкатегории">
          {subs.map((s) => <Row key={s.id} title={s.name} chevron onClick={() => push({ name: 'category', id: s.id, kind })} />)}
          <Row className="action" icon={Plus} color="#8E8E93" iconSize={28} title="Добавить подкатегорию" onClick={() => push({ name: 'category', kind, parentId: existing.id })} />
        </Section>
      )}

      {existing && (
        <div className="list">
          {!existing.archived && (
            <>
              <Row className="action" icon={ArrowUp} color="#8E8E93" title="Переместить выше" onClick={() => move(-1)} sub={pos === 0 ? 'уже первая' : undefined} />
              <Row className="action" icon={ArrowDown} color="#8E8E93" title="Переместить ниже" onClick={() => move(1)} sub={pos === siblings.length - 1 ? 'уже последняя' : undefined} />
            </>
          )}
          <Row className="action" icon={Archive} color="#8E8E93" title={existing.archived ? 'Вернуть из архива' : 'Убрать в архив'} sub={existing.archived ? undefined : 'старые операции сохранятся'} onClick={archive} />
        </div>
      )}
    </main>
  );
}
