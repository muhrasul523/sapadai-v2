import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileSpreadsheet,
  Play,
  Search,
  Square,
  Trash2,
  Upload,
  UsersRound,
} from 'lucide-react';
import {
  downloadContactsTemplateXlsx,
  exportRowsToXlsx,
  extractPhonesFromText,
  getNowWitaString,
  parseContactsFromSpreadsheet,
  validatePhoneBatch,
} from '../../services/superAdminService';
import { SortableHeader, type SortDirection } from '../../components/DataTableControls';
import { SmartLoader } from '../../components/SmartLoader';
import type {
  NumberCheckEntry,
  UserAccount,
  WaGroupInfo,
} from '../../types/sapadai';

interface NumberCheckerModuleProps {
  entries: NumberCheckEntry[];
  setEntries: React.Dispatch<React.SetStateAction<NumberCheckEntry[]>>;
  users: UserAccount[];
  groups: WaGroupInfo[];
  onSendActiveToGroupCreator: (activeEntries: NumberCheckEntry[]) => void;
  onToast: (msg: string) => void;
}

export const NumberCheckerModule: React.FC<NumberCheckerModuleProps> = ({
  entries,
  setEntries,
  users,
  groups,
  onSendActiveToGroupCreator,
  onToast,
}) => {
  const [pasteText, setPasteText] = useState('');
  const [selectedGroupJid, setSelectedGroupJid] = useState(groups[0]?.jid || '');
  const [batchSize, setBatchSize] = useState<10 | 25 | 50>(10);
  const [filter, setFilter] = useState<'Semua' | 'Aktif' | 'Tidak Aktif'>('Semua');
  const [search, setSearch] = useState('');
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  type NumberSortKey = 'name' | 'phone' | 'source' | 'status';
  const [numSort, setNumSort] = useState<{ key: NumberSortKey; dir: SortDirection } | null>(null);
  const toggleNumSort = (key: NumberSortKey) => {
    setNumSort((prev) => (prev && prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  };
  const stopRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const mergeUnique = (incoming: NumberCheckEntry[]) => {
    setEntries((prev) => {
      const seen = new Set(prev.map((e) => e.phone));
      const next = [...prev];
      let added = 0;
      for (const item of incoming) {
        if (!seen.has(item.phone)) {
          seen.add(item.phone);
          next.push(item);
          added++;
        }
      }
      onToast(`${added} nomor unik ditambahkan ke antrean cek (duplikat otomatis dilewati).`);
      return next;
    });
  };

  const handleAddManual = () => {
    const parsed = extractPhonesFromText(pasteText, 'Manual');
    if (parsed.length === 0) {
      onToast('Tidak ditemukan nomor WA Indonesia yang valid pada teks.');
      return;
    }
    mergeUnique(parsed);
    setPasteText('');
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseContactsFromSpreadsheet(file);
      if (parsed.length === 0) {
        onToast('File tidak mengandung kolom nomor WA yang dikenali.');
      } else {
        mergeUnique(parsed);
      }
    } catch {
      onToast('Gagal membaca file Excel/CSV.');
    }
    e.target.value = '';
  };

  const handleScrapGroup = () => {
    const grp = groups.find((g) => g.jid === selectedGroupJid);
    if (!grp) return;
    mergeUnique(
      grp.participants.map((p) => ({
        id: `GRP-${p.phone}`,
        name: p.displayName,
        phone: p.phone,
        source: 'Scrap Grup',
        status: 'Menunggu',
      }))
    );
  };

  const handleImportDirectory = () => {
    mergeUnique(
      users.map((u) => ({
        id: `DIR-${u.whatsapp}`,
        name: u.namaLengkap,
        phone: u.whatsapp,
        source: 'Direktori SAPADAI',
        status: 'Menunggu',
      }))
    );
  };

  const handleStartValidation = async () => {
    if (entries.length === 0) {
      onToast('Masukkan daftar nomor terlebih dahulu.');
      return;
    }
    stopRef.current = false;
    setChecking(true);
    const knownActive = new Set(users.map((u) => u.whatsapp));
    const total = entries.length;
    setProgress({ done: 0, total });

    for (let i = 0; i < entries.length; i += batchSize) {
      if (stopRef.current) break;
      const batch = entries.slice(i, i + batchSize);
      // ALWAYS pass phones as array (`phones: [...]`) per Wapisender Modul 06 fix!
      const results = await validatePhoneBatch(
        batch.map((b) => b.phone),
        knownActive
      );
      const checkedAt = getNowWitaString();
      setEntries((prev) =>
        prev.map((item) =>
          results[item.phone]
            ? { ...item, status: results[item.phone], checkedAt }
            : item
        )
      );
      setProgress({ done: Math.min(total, i + batch.length), total });
    }

    setChecking(false);
    onToast(
      stopRef.current
        ? 'Validasi massal dihentikan.'
        : 'Pengecekan keaktifan nomor WA selesai (disimpan ringan di memori browser).'
    );
  };

  const stats = useMemo(() => {
    const aktif = entries.filter((e) => e.status === 'Aktif').length;
    const tidakAktif = entries.filter((e) => e.status === 'Tidak Aktif').length;
    return { total: entries.length, aktif, tidakAktif };
  }, [entries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (filter !== 'Semua' && e.status !== filter) return false;
      if (q && !e.name.toLowerCase().includes(q) && !e.phone.includes(q)) return false;
      return true;
    });
    if (!numSort) return list;
    const factor = numSort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (numSort.key) {
        case 'name':
          cmp = String(a.name || '').localeCompare(String(b.name || ''), 'id', { sensitivity: 'base' });
          break;
        case 'phone':
          cmp = String(a.phone || '').localeCompare(String(b.phone || ''));
          break;
        case 'source':
          cmp = String(a.source || '').localeCompare(String(b.source || ''), 'id', { sensitivity: 'base' });
          break;
        case 'status':
          cmp = String(a.status || '').localeCompare(String(b.status || ''), 'id', { sensitivity: 'base' });
          break;
      }
      return cmp * factor;
    });
  }, [entries, filter, search, numSort]);

  const handleExportExcel = () => {
    exportRowsToXlsx(
      `cek-nomor-wa-${filter.toLowerCase().replace(/\s+/g, '-')}.xlsx`,
      'HasilCekNomor',
      filtered.map((e, idx) => ({
        No: idx + 1,
        Nama: e.name,
        'Nomor WA': e.phone,
        Sumber: e.source,
        Status: e.status,
        'Waktu Cek': e.checkedAt || '-',
      }))
    );
    onToast(`Hasil validasi (${filtered.length} nomor) diekspor ke Excel (.xlsx).`);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
          Khusus Super Admin · Wapisender /api/device/validate (Array Payload)
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Cek Keaktifan Nomor WhatsApp Massal
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          Validasi nomor WA secara ringan di memori browser (tidak membebani Google Sheets), dukung 4 sumber input, ekspor Excel, dan teruskan nomor aktif langsung ke Buat Grup.
        </p>
      </div>

      {/* 3 KPI Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card p-5">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Total Nomor dalam Antrean</div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {stats.total}
          </div>
        </div>
        <div className="surface-card p-5">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Aktif di WhatsApp</div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
            {stats.aktif}
          </div>
        </div>
        <div className="surface-card p-5">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Tidak Aktif / Tidak Terdaftar</div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-red-600 dark:text-red-400">
            {stats.tidakAktif}
          </div>
        </div>
      </div>

      {/* 4 Input Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 surface-card p-5 space-y-4 text-xs">
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Empat Sumber Input Nomor
          </h2>

          {/* Source 1: Manual / Paste */}
          <div className="space-y-2">
            <label className="block font-semibold" style={{ color: 'var(--text-primary)' }}>
              1. Input Manual / Paste Teks Bebas
            </label>
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'081234567890\nUstadz Ahmad, 082188901101'}
              className="input-field w-full px-3 py-2"
            />
            <button
              type="button"
              onClick={handleAddManual}
              className="rounded-lg border px-3 py-1.5 font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            >
              Ekstrak & Tambah ke Antrean
            </button>
          </div>

          {/* Source 2: Excel / CSV */}
          <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              2. Impor Excel (.xlsx) / CSV
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Unggah .xlsx / .csv</span>
              </button>
              <button
                type="button"
                onClick={() => downloadContactsTemplateXlsx()}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Unduh Template .xlsx</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleUploadFile}
                className="hidden"
              />
            </div>
          </div>

          {/* Source 3: Scrap from Group */}
          <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              3. Scrap Peserta Grup WhatsApp
            </div>
            <div className="flex gap-2">
              <select
                value={selectedGroupJid}
                onChange={(e) => setSelectedGroupJid(e.target.value)}
                className="input-field flex-1 px-2.5 py-2"
              >
                {groups.map((g) => (
                  <option key={g.jid} value={g.jid}>
                    {g.name} ({g.participants.length})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleScrapGroup}
                className="rounded-lg border px-3 py-2 font-semibold cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Tarik
              </button>
            </div>
          </div>

          {/* Source 4: Directory */}
          <div className="pt-3 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                4. Direktori Dai/Daiyah & Pengurus
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {users.length} nomor terdaftar di SAPADAI
              </div>
            </div>
            <button
              type="button"
              onClick={handleImportDirectory}
              className="rounded-lg border px-3 py-1.5 font-semibold cursor-pointer whitespace-nowrap"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
            >
              Impor Semua
            </button>
          </div>
        </div>

        {/* Right Column: Run Controls & Results Table */}
        <div className="lg:col-span-7 space-y-4">
          <div className="surface-card p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>Ukuran Batch:</span>
                {([10, 25, 50] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setBatchSize(sz)}
                    className="rounded-lg border px-2.5 py-1 font-semibold tabular-nums cursor-pointer"
                    style={{
                      borderColor: batchSize === sz ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: batchSize === sz ? 'var(--accent-soft)' : 'transparent',
                      color: batchSize === sz ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {sz}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {entries.length > 0 && !checking && (
                  <button
                    type="button"
                    onClick={() => setEntries([])}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 font-semibold text-red-600 dark:text-red-400 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Bersihkan
                  </button>
                )}
                {checking ? (
                  <button
                    type="button"
                    onClick={() => {
                      stopRef.current = true;
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 text-white px-4 py-2 font-semibold cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5" /> Hentikan
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartValidation}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" /> Mulai Cek Nomor
                  </button>
                )}
              </div>
            </div>

            {progress.total > 0 && (
              <div className="pt-1">
                <SmartLoader
                  variant="percent"
                  percent={Math.round((progress.done / progress.total) * 100)}
                  label={`Validasi batch WA (${progress.done}/${progress.total})`}
                />
              </div>
            )}

            {/* Filter & Action Toolbar */}
            <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-1">
                {(['Semua', 'Aktif', 'Tidak Aktif'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className="rounded-lg px-2.5 py-1 font-semibold cursor-pointer"
                    style={{
                      backgroundColor: filter === f ? 'var(--accent-soft)' : 'transparent',
                      color: filter === f ? 'var(--accent-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={stats.aktif === 0}
                  onClick={() => {
                    const activeNums = entries.filter((e) => e.status === 'Aktif').map((e) => e.phone);
                    navigator.clipboard?.writeText(activeNums.join('\n'));
                    onToast(`${activeNums.length} nomor aktif disalin.`);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold cursor-pointer disabled:opacity-40"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <Copy className="h-3.5 w-3.5" /> Salin Aktif
                </button>
                <button
                  type="button"
                  disabled={filtered.length === 0}
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold cursor-pointer disabled:opacity-40"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <Download className="h-3.5 w-3.5" /> Excel
                </button>
                <button
                  type="button"
                  disabled={stats.aktif === 0}
                  onClick={() => {
                    const activeOnly = entries.filter((e) => e.status === 'Aktif');
                    onSendActiveToGroupCreator(activeOnly);
                  }}
                  className="btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-40"
                >
                  <UsersRound className="h-3.5 w-3.5" /> Kirim Aktif ke Buat Grup
                </button>
              </div>
            </div>
          </div>

          <div className="surface-card overflow-hidden">
            <div className="px-4 py-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama atau nomor dalam tabel hasil..."
                  className="input-field w-full pl-9 pr-3 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="overflow-x-auto max-h-[380px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b sticky top-0"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <SortableHeader label="Nama" sortKey="name" activeKey={numSort?.key || ('' as NumberSortKey)} direction={numSort?.dir || 'asc'} onToggle={toggleNumSort} className="py-2.5 px-4 font-semibold" />
                    <SortableHeader label="Nomor WA (628...)" sortKey="phone" activeKey={numSort?.key || ('' as NumberSortKey)} direction={numSort?.dir || 'asc'} onToggle={toggleNumSort} className="py-2.5 px-3 font-semibold" />
                    <SortableHeader label="Sumber" sortKey="source" activeKey={numSort?.key || ('' as NumberSortKey)} direction={numSort?.dir || 'asc'} onToggle={toggleNumSort} className="py-2.5 px-3 font-semibold" />
                    <SortableHeader label="Status WA" sortKey="status" activeKey={numSort?.key || ('' as NumberSortKey)} direction={numSort?.dir || 'asc'} onToggle={toggleNumSort} className="py-2.5 px-4 font-semibold" />
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {filtered.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 px-4 font-medium" style={{ color: 'var(--text-primary)' }}>
                        {e.name}
                      </td>
                      <td className="py-2.5 px-3 font-mono-code" style={{ color: 'var(--text-secondary)' }}>
                        {e.phone}
                      </td>
                      <td className="py-2.5 px-3" style={{ color: 'var(--text-muted)' }}>
                        {e.source}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">
                        <span
                          className={
                            e.status === 'Aktif'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : e.status === 'Tidak Aktif'
                                ? 'text-red-600 dark:text-red-400'
                                : ''
                          }
                          style={e.status === 'Menunggu' ? { color: 'var(--text-muted)' } : undefined}
                        >
                          {e.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                        Belum ada nomor dalam daftar. Tambahkan dari salah satu dari 4 sumber input di samping.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
