import { useRef, useState } from 'react';
import { DownloadSimple, FileCsv, UploadSimple, Trash, Warning } from '@phosphor-icons/react';
import { useStore } from '../store';
import { useNav } from '../nav';
import type { Backup as BackupData } from '../model';
import { isoDate } from '../format';
import { IconSquare, NavBar, Row, Section } from '../ui';

async function shareOrDownload(name: string, content: string, mime: string) {
  const file = new File([content], name, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  // На iPhone «Поделиться» сразу предлагает «Сохранить в Файлы» / iCloud Drive.
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

function csvCell(v: string | number) {
  const s = String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function validBackup(x: unknown): x is BackupData {
  const b = x as BackupData;
  return !!b && b.app === 'uchet' && b.version === 1 &&
    Array.isArray(b.accounts) && Array.isArray(b.categories) && Array.isArray(b.operations) &&
    !!b.settings && typeof b.settings === 'object' && !Array.isArray(b.settings) &&
    (b.settings.plans === undefined || (Array.isArray(b.settings.plans) && b.settings.plans.every((p) =>
      p && typeof p.id === 'string' && typeof p.name === 'string' && Number.isSafeInteger(p.amount) &&
      ['budget', 'template', 'regular', 'debt', 'goal', 'asset'].includes(p.kind))));
}

export function Backup() {
  const store = useStore();
  const { operations, catById, accById, settings, updateSettings, importBackup, resetAll, exportBackup } = store;
  const { pop, showToast } = useNav();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupData | null>(null);
  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const exportJson = async () => {
    const data = await exportBackup();
    const ok = await shareOrDownload(`uchet-${isoDate(new Date())}.json`, JSON.stringify(data), 'application/json');
    if (ok) {
      await updateSettings({ lastBackup: Date.now() });
      showToast({ text: 'Резервная копия готова' });
    }
  };

  const exportCsv = async () => {
    const head = ['Дата', 'Время', 'Тип', 'Сумма', 'Счёт', 'Счёт получателя', 'Категория', 'Подкатегория', 'Заметка', 'В статистике'];
    const types: Record<string, string> = { expense: 'Расход', income: 'Доход', transfer: 'Перевод', adjust: 'Корректировка' };
    const rows = [...operations].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)).map((o) => {
      const c = o.categoryId ? catById.get(o.categoryId) : undefined;
      const top = c?.parentId ? catById.get(c.parentId) : c;
      const signed = o.type === 'expense' ? -o.amount : o.amount;
      return [
        o.date, o.time, types[o.type], (signed / 100).toFixed(2).replace('.', ','),
        accById.get(o.accountId)?.name || '', o.toAccountId ? accById.get(o.toAccountId)?.name || '' : '',
        top?.name || '', c?.parentId ? c.name : '', o.note, o.excluded ? 'нет' : 'да',
      ].map(csvCell).join(';');
    });
    // BOM — чтобы Excel правильно открыл кириллицу
    await shareOrDownload(`uchet-${isoDate(new Date())}.csv`, '﻿' + [head.join(';'), ...rows].join('\n'), 'text/csv');
  };

  const pick = async (f: File | undefined) => {
    setError('');
    setPending(null);
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!validBackup(data)) throw new Error('bad');
      setPending(data);
    } catch {
      setError('Это не похоже на резервную копию этого приложения.');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const restore = async () => {
    if (!pending) return;
    try {
      await importBackup(pending);
      setPending(null);
      showToast({ text: 'Данные восстановлены' });
    } catch {
      setError('Не удалось восстановить копию. Данные не заменены.');
    }
  };

  const last = settings.lastBackup ? new Date(settings.lastBackup).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'ещё не делали';

  return (
    <main className="screen no-tabbar">
      <NavBar back={{ label: 'Настройки', onClick: pop }} />
      <h1 className="large-title">Резервная копия</h1>
      <div className="subtitle">Последняя копия: <strong>{last}</strong></div>

      <Section footer="Файл со всеми счетами, категориями, операциями и планами. На iPhone выбери «Сохранить в Файлы» и папку в iCloud Drive — так копия переживёт смену телефона.">
        <Row className="action" icon={DownloadSimple} color="#007AFF" title="Сохранить резервную копию" sub="файл .json" onClick={exportJson} />
      </Section>

      <Section footer="Таблица операций для Excel или Numbers. Восстановить из неё нельзя — для этого нужна копия .json.">
        <Row className="action" icon={FileCsv} color="#2A9D48" title="Выгрузить в таблицу" sub={`файл .csv · ${operations.length} операций`} onClick={exportCsv} />
      </Section>

      <Section footer="Текущие данные на телефоне будут заменены данными из файла.">
        <Row className="action" icon={UploadSimple} color="#E86A00" title="Восстановить из копии" sub="выбрать файл .json" onClick={() => fileRef.current?.click()} />
      </Section>
      <input ref={fileRef} type="file" accept="application/json,.json" className="visually-hidden" aria-label="Файл резервной копии" onChange={(e) => pick(e.target.files?.[0])} />
      {error && <div className="banner" role="alert"><IconSquare icon={Warning} color="#FF3B30" /><span style={{ flex: 1, fontSize: 15 }}>{error}</span></div>}
      {pending && (
        <div className="card" role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <strong style={{ fontWeight: 600 }}>Восстановить копию от {new Date(pending.exportedAt).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}?</strong>
          <span style={{ fontSize: 15, color: 'var(--text2)' }}>В ней {pending.operations.length} операций и {pending.accounts.length} счетов. Всё, что сейчас в приложении, будет заменено.</span>
          <div className="grid2">
            <button className="btn secondary" style={{ background: 'var(--card2)' }} onClick={() => setPending(null)}>Отмена</button>
            <button className="btn" onClick={restore}>Восстановить</button>
          </div>
        </div>
      )}

      <Section>
        {!confirmReset ? (
          <Row className="danger" icon={Trash} color="#FF3B30" title="Удалить все данные" onClick={() => setConfirmReset(true)} />
        ) : (
          <div style={{ padding: '14px 16px 14px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span style={{ fontSize: 15 }}>Удалить все операции, счета, категории и планы без возможности вернуть? Сначала лучше сохранить копию.</span>
            <div className="grid2">
              <button className="btn secondary" style={{ background: 'var(--card2)' }} onClick={() => setConfirmReset(false)}>Отмена</button>
              <button className="btn" style={{ background: 'var(--danger)', color: '#FFFFFF' }} onClick={async () => { await resetAll(); setConfirmReset(false); showToast({ text: 'Все данные удалены' }); }}>Удалить</button>
            </div>
          </div>
        )}
      </Section>
    </main>
  );
}
