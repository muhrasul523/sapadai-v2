import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  PhoneCall,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { apiService } from '../../services/apiService';
import type { KelompokDai, UserAccount, WaCheckNumberResult } from '../../types/sapadai';
import { normalizeWhatsApp } from '../../utils/formatters';
import { compareProvinsiByCode } from '../../services/wilayahService';

function isStatusAktif(status?: string): boolean {
  const s = String(status || 'Aktif').trim().toLowerCase();
  return s === '' || s === 'aktif';
}

interface WaCheckNumberTabProps {
  activeSessionId: string;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  onToast: (msg: string) => void;
}

interface BulkCheckRow {
  label: string;
  id?: string;
  provinsi?: string;
  result: WaCheckNumberResult;
}

export const WaCheckNumberTab: React.FC<WaCheckNumberTabProps> = ({
  activeSessionId,
  users,
  kelompokList,
  onToast,
}) => {
  const [mode, setMode] = useState<'single' | 'manual_bulk' | 'audit_dai'>('single');

  // Single check
  const [singlePhone, setSinglePhone] = useState('');
  const [checkingSingle, setCheckingSingle] = useState(false);
  const [singleResult, setSingleResult] = useState<WaCheckNumberResult | null>(null);
  const [gatewayWarning, setGatewayWarning] = useState('');

  // Manual Bulk
  const [bulkInput, setBulkInput] = useState('');
  const [checkingBulk, setCheckingBulk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 });
  const [bulkRows, setBulkRows] = useState<BulkCheckRow[]>([]);
  const [resultFilter, setResultFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Audit Dai Filter
  const [daiStatusFilter, setDaiStatusFilter] = useState<'Aktif' | 'Semua'>('Aktif');
  const [daiKategoriFilter, setDaiKategoriFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [daiProvinsiFilter, setDaiProvinsiFilter] = useState('');
  const [daiKelompokFilter, setDaiKelompokFilter] = useState('');

  const daiOnlyUsers = useMemo(
    () =>
      users.filter(
        (u) => u.role === 'dai' || u.role === 'daiyah' || u.roles?.includes('dai') || u.roles?.includes('daiyah')
      ),
    [users]
  );

  const provinsiOptions = useMemo(() => {
    const set = new Set<string>();
    daiOnlyUsers.forEach((u) => {
      if (u.provinsiPenempatan) set.add(u.provinsiPenempatan);
    });
    return Array.from(set).sort(compareProvinsiByCode);
  }, [daiOnlyUsers]);

  const filteredDaiTargets = useMemo(() => {
    const kelObj = kelompokList.find((k) => k.id === daiKelompokFilter);
    const kelMemberSet = kelObj ? new Set(kelObj.memberIds || []) : null;
    return daiOnlyUsers.filter((u) => {
      if (daiStatusFilter === 'Aktif' && !isStatusAktif(u.statusKeaktifan)) return false;
      if (daiKategoriFilter !== 'ALL' && u.gender !== daiKategoriFilter) return false;
      if (daiProvinsiFilter && u.provinsiPenempatan !== daiProvinsiFilter) return false;
      if (kelMemberSet && !kelMemberSet.has(u.id)) return false;
      return Boolean(normalizeWhatsApp(u.whatsapp || ''));
    });
  }, [daiOnlyUsers, daiStatusFilter, daiKategoriFilter, daiProvinsiFilter, daiKelompokFilter, kelompokList]);

  const handleCheckSingle = async (forceRefresh = false) => {
    if (!singlePhone.trim()) return;
    setCheckingSingle(true);
    setGatewayWarning('');
    try {
      const res = await apiService.waCheckNumber({
        phone: singlePhone.trim(),
        sessionId: activeSessionId,
        forceRefresh,
      });
      if (!res.gatewayConnected) {
        setGatewayWarning(res.message || 'Perangkat WA belum terhubung.');
      }
      if (res.result) {
        setSingleResult(res.result);
      } else if (res.error) {
        onToast(res.error);
      }
    } finally {
      setCheckingSingle(false);
    }
  };

  const runBatchCheck = async (
    entries: Array<{ phone: string; label: string; id?: string; provinsi?: string }>
  ) => {
    if (entries.length === 0) {
      onToast('Tidak ada nomor valid untuk diperiksa.');
      return;
    }
    setCheckingBulk(true);
    setGatewayWarning('');
    setBulkRows([]);
    setBulkProgress({ done: 0, total: entries.length });

    const CHUNK = 20;
    const collected: BulkCheckRow[] = [];
    try {
      for (let i = 0; i < entries.length; i += CHUNK) {
        const slice = entries.slice(i, i + CHUNK);
        const res = await apiService.waCheckNumber({
          phones: slice.map((s) => s.phone),
          sessionId: activeSessionId,
        });
        if (!res.gatewayConnected) {
          setGatewayWarning(res.message || 'Perangkat WA belum terhubung.');
        }
        slice.forEach((item, idx) => {
          const r = res.results[idx] || {
            phone: normalizeWhatsApp(item.phone),
            validFormat: true,
            checked: false,
            isRegistered: null,
            message: res.error || 'Tidak terverifikasi',
          };
          collected.push({
            label: item.label,
            id: item.id,
            provinsi: item.provinsi,
            result: r,
          });
        });
        setBulkRows([...collected]);
        setBulkProgress({ done: Math.min(entries.length, i + CHUNK), total: entries.length });
      }
      onToast(`Pengecekan selesai untuk ${collected.length} nomor WhatsApp.`);
    } finally {
      setCheckingBulk(false);
    }
  };

  const handleRunManualBulk = () => {
    const rawTokens = bulkInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const unique = Array.from(new Set(rawTokens)).slice(0, 100);
    void runBatchCheck(unique.map((p) => ({ phone: p, label: p })));
  };

  const handleRunAuditDai = () => {
    const limited = filteredDaiTargets.slice(0, 120);
    if (filteredDaiTargets.length > 120) {
      onToast('Menjalankan pemeriksaan 120 Dai pertama sesuai filter agar tetap cepat.');
    }
    void runBatchCheck(
      limited.map((u) => ({
        phone: u.whatsapp || '',
        label: u.namaLengkap,
        id: u.id,
        provinsi: u.provinsiPenempatan,
      }))
    );
  };

  const summary = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let unknown = 0;
    bulkRows.forEach((r) => {
      if (r.result.isRegistered === true) active++;
      else if (r.result.isRegistered === false) inactive++;
      else unknown++;
    });
    return { active, inactive, unknown };
  }, [bulkRows]);

  const visibleRows = useMemo(() => {
    return bulkRows.filter((r) => {
      if (resultFilter === 'active') return r.result.isRegistered === true;
      if (resultFilter === 'inactive') return r.result.isRegistered === false;
      return true;
    });
  }, [bulkRows, resultFilter]);

  const handleExportCsv = () => {
    const header = ['Nama/Label', 'ID Dai', 'Provinsi', 'Nomor WA', 'Status WA', 'Nama Profil WA', 'Keterangan'];
    const lines = [
      header.join(','),
      ...bulkRows.map((r) =>
        [
          `"${(r.label || '').replace(/"/g, '""')}"`,
          `"${r.id || ''}"`,
          `"${r.provinsi || ''}"`,
          `"${r.result.phone}"`,
          r.result.isRegistered === true
            ? 'AKTIF'
            : r.result.isRegistered === false
              ? 'TIDAK AKTIF'
              : 'BELUM TERVERIFIKASI',
          `"${(r.result.name || '').replace(/"/g, '""')}"`,
          `"${(r.result.message || '').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cek_Nomor_WA_SAPADAI_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck className="w-5 h-5 text-[#00a884]" />
              Cek Nomor WhatsApp Aktif
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Validasi keaktifan nomor WA secara tunggal, massal, atau audit langsung seluruh nomor WA Dai / Daiyah.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'single' as const, label: 'Cek Tunggal', icon: PhoneCall },
              { id: 'audit_dai' as const, label: 'Audit Nomor Dai', icon: Users },
              { id: 'manual_bulk' as const, label: 'Cek Massal Manual', icon: Search },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMode(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                    mode === t.id
                      ? 'bg-[#00a884] text-white border-[#00a884]'
                      : 'surface-muted'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {gatewayWarning && (
          <div
            className="rounded-xl border p-3 text-xs flex items-center gap-2"
            style={{
              backgroundColor: 'var(--semantic-warning-bg)',
              borderColor: 'var(--semantic-warning-border)',
              color: 'var(--semantic-warning-text)',
            }}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{gatewayWarning}</span>
          </div>
        )}

        {/* MODE 1: SINGLE CHECK */}
        {mode === 'single' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                value={singlePhone}
                onChange={(e) => setSinglePhone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleCheckSingle(false);
                }}
                placeholder="Masukkan nomor WA (contoh: 081234567890 atau 62812...)"
                className="input-field flex-1 text-sm font-mono"
              />
              <button
                type="button"
                disabled={checkingSingle || !singlePhone.trim()}
                onClick={() => void handleCheckSingle(false)}
                className="btn-primary text-xs px-5"
                style={{ backgroundColor: '#00a884', color: '#ffffff' }}
              >
                {checkingSingle ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                Periksa WA Aktif
              </button>
            </div>

            {singleResult && (
              <div
                className="rounded-xl border p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                style={{
                  backgroundColor:
                    singleResult.isRegistered === true
                      ? 'var(--semantic-success-bg)'
                      : singleResult.isRegistered === false
                        ? 'var(--semantic-error-bg)'
                        : 'var(--semantic-warning-bg)',
                  borderColor:
                    singleResult.isRegistered === true
                      ? 'var(--semantic-success-border)'
                      : singleResult.isRegistered === false
                        ? 'var(--semantic-error-border)'
                        : 'var(--semantic-warning-border)',
                }}
              >
                <div className="flex items-center gap-3">
                  {singleResult.avatarUrl ? (
                    <img
                      src={singleResult.avatarUrl}
                      alt={singleResult.name || singleResult.phone}
                      className="w-12 h-12 rounded-full object-cover shrink-0"
                    />
                  ) : singleResult.isRegistered === true ? (
                    <CheckCircle2 className="w-9 h-9 text-emerald-600 shrink-0" />
                  ) : singleResult.isRegistered === false ? (
                    <XCircle className="w-9 h-9 text-rose-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-9 h-9 text-amber-600 shrink-0" />
                  )}
                  <div>
                    <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                      +{singleResult.phone}{' '}
                      {singleResult.name ? `· ${singleResult.name}` : ''}
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {singleResult.message}
                    </div>
                    {singleResult.about && (
                      <div className="text-[11px] mt-0.5 italic" style={{ color: 'var(--text-muted)' }}>
                        Bio: {singleResult.about}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={checkingSingle}
                  onClick={() => void handleCheckSingle(true)}
                  className="btn-secondary text-xs shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Cek Ulang Live
                </button>
              </div>
            )}
          </div>
        )}

        {/* MODE 2: AUDIT DAI */}
        {mode === 'audit_dai' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <select
                className="input-field text-xs"
                value={daiStatusFilter}
                onChange={(e) => setDaiStatusFilter(e.target.value as 'Aktif' | 'Semua')}
              >
                <option value="Aktif">Dai / Daiyah Aktif</option>
                <option value="Semua">Semua Status Keaktifan</option>
              </select>
              <select
                className="input-field text-xs"
                value={daiKategoriFilter}
                onChange={(e) => setDaiKategoriFilter(e.target.value as 'ALL' | 'L' | 'P')}
              >
                <option value="ALL">Semua (Dai & Daiyah)</option>
                <option value="L">Dai (Ikhwan)</option>
                <option value="P">Daiyah (Akhwat)</option>
              </select>
              <select
                className="input-field text-xs"
                value={daiKelompokFilter}
                onChange={(e) => setDaiKelompokFilter(e.target.value)}
              >
                <option value="">Semua Kelompok</option>
                {kelompokList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.namaKelompok} ({k.memberIds?.length || 0})
                  </option>
                ))}
              </select>
              <select
                className="input-field text-xs"
                value={daiProvinsiFilter}
                onChange={(e) => setDaiProvinsiFilter(e.target.value)}
              >
                <option value="">Semua Provinsi ({provinsiOptions.length})</option>
                {provinsiOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Ditemukan <strong>{filteredDaiTargets.length}</strong> Dai/Daiyah memiliki nomor WA sesuai filter.
              </span>
              <button
                type="button"
                disabled={checkingBulk || filteredDaiTargets.length === 0}
                onClick={handleRunAuditDai}
                className="btn-primary text-xs"
                style={{ backgroundColor: '#00a884', color: '#ffffff' }}
              >
                {checkingBulk ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {checkingBulk
                  ? `Memeriksa (${bulkProgress.done}/${bulkProgress.total})...`
                  : `Audit ${Math.min(120, filteredDaiTargets.length)} Nomor WA Dai`}
              </button>
            </div>
          </div>
        )}

        {/* MODE 3: MANUAL BULK */}
        {mode === 'manual_bulk' && (
          <div className="space-y-3">
            <textarea
              rows={4}
              value={bulkInput}
              onChange={(e) => setBulkInput(e.target.value)}
              placeholder={'Tempel daftar nomor WA (pisahkan per baris atau koma), contoh:\n081234567890\n6285299887766'}
              className="input-field text-xs font-mono"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={checkingBulk || !bulkInput.trim()}
                onClick={handleRunManualBulk}
                className="btn-primary text-xs"
                style={{ backgroundColor: '#00a884', color: '#ffffff' }}
              >
                {checkingBulk ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                {checkingBulk
                  ? `Memeriksa (${bulkProgress.done}/${bulkProgress.total})...`
                  : 'Cek Daftar Nomor'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BULK RESULTS TABLE */}
      {bulkRows.length > 0 && (
        <div className="surface-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setResultFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  resultFilter === 'all' ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
                }`}
              >
                Semua ({bulkRows.length})
              </button>
              <button
                type="button"
                onClick={() => setResultFilter('active')}
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  resultFilter === 'active'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'surface-muted text-emerald-700 dark:text-emerald-300'
                }`}
              >
                WA Aktif ({summary.active})
              </button>
              <button
                type="button"
                onClick={() => setResultFilter('inactive')}
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  resultFilter === 'inactive'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'surface-muted text-rose-700 dark:text-rose-300'
                }`}
              >
                Tidak Aktif ({summary.inactive})
              </button>
            </div>
            <button type="button" onClick={handleExportCsv} className="btn-secondary text-xs">
              <Download className="w-3.5 h-3.5" />
              Unduh CSV
            </button>
          </div>

          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-[var(--bg-surface-muted)]">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Nama / Label</th>
                  <th className="text-left px-3 py-2 font-semibold">Nomor WA</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-left px-3 py-2 font-semibold">Info WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {visibleRows.map((row, idx) => (
                  <tr key={`${row.result.phone}-${idx}`}>
                    <td className="px-3 py-2">
                      <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {row.label}
                      </div>
                      {(row.id || row.provinsi) && (
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {[row.id, row.provinsi].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono">{row.result.phone}</td>
                    <td className="px-3 py-2">
                      {row.result.isRegistered === true ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: 'var(--semantic-success-badge-bg)',
                            color: 'var(--semantic-success-text)',
                          }}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Aktif
                        </span>
                      ) : row.result.isRegistered === false ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: 'var(--semantic-error-badge-bg)',
                            color: 'var(--semantic-error-text)',
                          }}
                        >
                          <XCircle className="w-3 h-3" />
                          Tidak Aktif
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: 'var(--semantic-warning-badge-bg)',
                            color: 'var(--semantic-warning-text)',
                          }}
                        >
                          <AlertTriangle className="w-3 h-3" />
                          Belum Dicek
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {row.result.name ? <span className="font-semibold mr-1">{row.result.name} ·</span> : null}
                      {row.result.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
