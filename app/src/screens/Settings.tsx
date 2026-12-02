import { CreditCard, Tag, Palette, SquaresFour, CalendarBlank, CloudArrowUp, ShieldCheck, Coins } from '@phosphor-icons/react';
import { useStore } from '../store';
import { useNav } from '../nav';
import { IconSquare, NavBar, Row, Section } from '../ui';
import { ACCENTS } from '../model';

export function Settings() {
  const { accounts, categories, settings, updateSettings } = useStore();
  const { pop, push } = useNav();
  const themeName = settings.theme === 'system' ? 'Как в iOS' : settings.theme === 'dark' ? 'Тёмная' : 'Светлая';
  const accent = ACCENTS.find((a) => a.name === settings.accent)?.name || ACCENTS[0].name;
  const last = settings.lastBackup ? new Date(settings.lastBackup).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : 'ещё не делали';

  return (
    <main className="screen no-tabbar">
      <NavBar back={{ label: 'Главная', onClick: pop }} />
      <h1 className="large-title">Настройки</h1>

      <Section title="Данные">
        <Row icon={CreditCard} color="#007AFF" title="Счета" value={accounts.filter((a) => !a.archived).length} chevron onClick={() => push({ name: 'accounts' })} />
        <Row icon={Tag} color="#E86A00" title="Категории расходов" value={categories.filter((c) => c.kind === 'expense' && !c.archived && !c.parentId).length} chevron onClick={() => push({ name: 'categories', kind: 'expense' })} />
        <Row icon={Coins} color="#2A9D48" title="Категории доходов" value={categories.filter((c) => c.kind === 'income' && !c.archived && !c.parentId).length} chevron onClick={() => push({ name: 'categories', kind: 'income' })} />
      </Section>

      <Section title="Вид">
        <Row icon={Palette} color="#5856D6" title="Оформление" sub={`${themeName} · ${accent.toLowerCase()}`} chevron onClick={() => push({ name: 'appearance' })} />
        <Row icon={SquaresFour} color="#007AFF" title="Главная" sub="блоки и их порядок" chevron onClick={() => push({ name: 'homeEdit' })} />
        <div className="row">
          <IconSquare icon={CalendarBlank} color="#FF3B30" />
          <span className="row-body">
            <label htmlFor="mstart" className="row-text">
              <span className="row-title">Начало месяца</span>
              <span className="row-sub">удобно считать от зарплаты</span>
            </label>
            <select
              id="mstart"
              value={settings.monthStart}
              onChange={(e) => updateSettings({ monthStart: Number(e.target.value) })}
              style={{ border: 'none', background: 'var(--card2)', borderRadius: 8, height: 32, padding: '0 8px', fontSize: 15 }}
            >
              {Array.from({ length: 28 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}-е число</option>)}
            </select>
          </span>
        </div>
      </Section>

      <Section title="Резервная копия" footer="Данные хранятся только на этом телефоне. Копию можно сохранить в «Файлы» или iCloud Drive.">
        <Row icon={CloudArrowUp} color="#1E90A8" title="Экспорт и восстановление" sub={`последняя копия: ${last}`} chevron onClick={() => push({ name: 'backup' })} />
      </Section>

      <Section title="О приложении">
        <Row icon={ShieldCheck} color="#8E8E93" title="Учёт расходов" sub="версия 1.0 · этап 1 · без интернета и регистрации" />
      </Section>
    </main>
  );
}
