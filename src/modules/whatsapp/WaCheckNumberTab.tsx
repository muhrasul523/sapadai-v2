import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  PhoneCall,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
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

function formatDurationId(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  if (s < 60) return `${s} dtk`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m} mnt ${rem} dtk` : `${m} mnt`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h} jam ${remM} mnt` : `${h} jam`;
}

interface WaCheckNumberTabProps {
  activeSessionId: string;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  onToast: (msg: string) => void;
}

type BulkRowState = 'pending' | 'checking' | 'done';

interface BulkCheckRow {
  rowKey: string;
  label: string;
  id?: string;
  kelompok?: string;
  provinsi?: string;
  rawPhone: string;
  state: BulkRowState;
  result: WaCheckNumberResult;
}

const CHUNK_SIZE = 15;
const EST_SEC_PER_BATCH = 3.2; // estimasi awal ~3,2 detik per batch 15 nomor via GAS -> WAGate
const BATCH_PAUSE_MS = 300;

export const WaCheckNumberTab: React.FC<WaCheckNumberTabProps> = ({
  activeSessionId,
  users,
  kelompokList,
  onToast,
}) => {
  const [mode, setMode] = useState<'single' | 'audit_dai' | 'manual_bulk'>('audit_dai');

  // Single check
  const [singlePhone, setSinglePhone] = useState('');
  const [checkingSingle, setCheckingSingle] = useState(false);
  const [singleResult, setSingleResult] = useState<WaCheckNumberResult | null>(null);
  const [gatewayWarning, setGatewayWarning] = useState('');

  // Manual Bulk & Audit Dai shared staged runner
  const [bulkInput, setBulkInput] = useState('');
  const [checkingBulk, setCheckingBulk] = useState(false);
  const [wasStopped, setWasStopped] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({
    done: 0,
    total: 0,
    batchIndex: 0,
    totalBatches: 0,
    elapsedSec: 0,
    etaSec: 0,
  });
  const [bulkRows, setBulkRows] = useState<BulkCheckRow[]>([]);
  const [bulkSourceMode, setBulkSourceMode] = useState<'audit_dai' | 'manual_bulk' | null>(null);
  const [resultFilter, setResultFilter] = useState<'all' | 'active' | 'inactive' | 'pending'>('all');
  const [resultSearch, setResultSearch] = useState('');
  const [pageSize, setPageSize] = useState<number | 'ALL'>(50);
  const [page, setPage] = useState(1);

  const abortRef = useRef(false);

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

  const userKelompokMap = useMemo(() => {
    const map = new Map<string, string[]>();
    kelompokList.forEach((k) => {
      (k.memberIds || []).forEach((mid) => {
        const list = map.get(mid) || [];
        list.push(k.namaKelompok);
        map.set(mid, list);
      });
    });
    return map;
  }, [kelompokList]);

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

  const buildDaiInitialRows = (targets: UserAccount[]): BulkCheckRow[] =>
    targets.map((u, idx) => {
      const norm = normalizeWhatsApp(u.whatsapp || '');
      return {
        rowKey: `${u.id}-${norm}-${idx}`,
        label: u.namaLengkap,
        id: u.id,
        kelompok: (userKelompokMap.get(u.id) || []).join(', ') || undefined,
        provinsi: u.provinsiPenempatan,
        rawPhone: u.whatsapp || '',
        state: 'pending',
        result: {
          phone: norm,
          validFormat: Boolean(norm && norm.length >= 10),
          checked: false,
          isRegistered: null,
          message: 'Menunggu pemeriksaan',
        },
      };
    });

  // Tampilkan daftar lengkap seluruh Dai sesuai filter saat mode audit_dai aktif (bila tidak sedang memeriksa)
  useEffect(() => {
    if (mode !== 'audit_dai' || checkingBulk) return;
    if (bulkSourceMode === 'manual_bulk') return;
    // Jika hasil sudah ada dan jumlah target sama persis, pertahankan hasil ceknya
    const existingCheckedCount = bulkRows.filter((r) => r.state === 'done').length;
    if (existingCheckedCount > 0 && bulkRows.length === filteredDaiTargets.length) {
      const sameIds = bulkRows.every((r, i) => r.id === filteredDaiTargets[i]?.id);
      if (sameIds) return;
    }
    setBulkRows(buildDaiInitialRows(filteredDaiTargets));
    setBulkSourceMode('audit_dai');
    setWasStopped(false);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, filteredDaiTargets]);

  useEffect(() => {
    return () => {
      abortRef.current = true;
    };
  }, []);

  const estimatedTotalBatches = Math.ceil(filteredDaiTargets.length / CHUNK_SIZE);
  const estimatedTotalSeconds = Math.ceil(estimatedTotalBatches * EST_SEC_PER_BATCH);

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

  const runStagedBatchCheck = async (
    initialRows: BulkCheckRow[],
    source: 'audit_dai' | 'manual_bulk',
    onlyPending = false
  ) => {
    const targetIndices = initialRows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => (!onlyPending ? true : row.state !== 'done' || row.result.isRegistered === null));

    if (targetIndices.length === 0) {
      onToast('Semua nomor pada daftar ini sudah diperiksa.');
      return;
    }

    abortRef.current = false;
    setWasStopped(false);
    setCheckingBulk(true);
    setGatewayWarning('');
    setBulkSourceMode(source);

    const working: BulkCheckRow[] = initialRows.map((r) =>
      onlyPending && r.state === 'done' && r.result.isRegistered !== null
        ? r
        : {
            ...r,
            state: 'pending',
            result: {
              ...r.result,
              checked: false,
              isRegistered: null,
              message: 'Menunggu giliran tahap...',
            },
          }
    );
    setBulkRows([...working]);

    const totalToCheck = targetIndices.length;
    const totalBatches = Math.ceil(totalToCheck / CHUNK_SIZE);
    const startedAt = Date.now();
    let processedCount = 0;

    setBulkProgress({
      done: 0,
      total: totalToCheck,
      batchIndex: 0,
      totalBatches,
      elapsedSec: 0,
      etaSec: Math.ceil(totalBatches * EST_SEC_PER_BATCH),
    });

    try {
      for (let b = 0; b < totalBatches; b++) {
        if (abortRef.current) {
          setWasStopped(true);
          onToast(
            `Pemeriksaan dihentikan pada ${processedCount} dari ${totalToCheck} nomor. Anda dapat melanjutkannya kapan saja.`
          );
          break;
        }

        const batchItems = targetIndices.slice(b * CHUNK_SIZE, (b + 1) * CHUNK_SIZE);
        // Tandai baris yang sedang dicek
        batchItems.forEach(({ index }) => {
          working[index] = {
            ...working[index],
            state: 'checking',
            result: {
              ...working[index].result,
              message: `Memeriksa (Tahap ${b + 1}/${totalBatches})...`,
            },
          };
        });
        setBulkRows([...working]);

        const res = await apiService.waCheckNumber({
          phones: batchItems.map(({ row }) => row.rawPhone || row.result.phone),
          sessionId: activeSessionId,
        });

        if (!res.gatewayConnected && res.message) {
          setGatewayWarning(res.message);
        }

        batchItems.forEach(({ index }, idx) => {
          const fallbackPhone = normalizeWhatsApp(working[index].rawPhone || working[index].result.phone);
          const r = res.results[idx] || {
            phone: fallbackPhone,
            validFormat: Boolean(fallbackPhone && fallbackPhone.length >= 10),
            checked: false,
            isRegistered: null,
            message: res.error || 'Belum terverifikasi (coba ulang)',
          };
          working[index] = {
            ...working[index],
            state: 'done',
            result: r,
          };
        });

        processedCount += batchItems.length;
        const elapsedSec = (Date.now() - startedAt) / 1000;
        const avgPerBatch = elapsedSec / (b + 1);
        const remainingBatches = totalBatches - (b + 1);
        const etaSec = Math.max(0, Math.round(remainingBatches * avgPerBatch));

        setBulkRows([...working]);
        setBulkProgress({
          done: processedCount,
          total: totalToCheck,
          batchIndex: b + 1,
          totalBatches,
          elapsedSec: Math.round(elapsedSec),
          etaSec,
        });

        if (b + 1 < totalBatches && !abortRef.current) {
          await new Promise((resolve) => window.setTimeout(resolve, BATCH_PAUSE_MS));
        }
      }

      if (!abortRef.current) {
        const activeCount = working.filter((r) => r.result.isRegistered === true).length;
        const inactiveCount = working.filter((r) => r.result.isRegistered === false).length;
        onToast(
          `Audit selesai (${working.length} nomor): ${activeCount} aktif, ${inactiveCount} tidak aktif.`
        );
      }
    } finally {
      setCheckingBulk(false);
    }
  };

  const handleStopCheck = () => {
    abortRef.current = true;
  };

  const handleRunManualBulk = () => {
    const rawTokens = bulkInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const unique = Array.from(new Set(rawTokens));
    if (unique.length === 0) {
      onToast('Masukkan minimal satu nomor WA.');
      return;
    }
    const rows: BulkCheckRow[] = unique.map((p, idx) => {
      const norm = normalizeWhatsApp(p);
      return {
        rowKey: `manual-${norm}-${idx}`,
        label: p,
        rawPhone: p,
        state: 'pending',
        result: {
          phone: norm || p,
          validFormat: Boolean(norm && norm.length >= 10),
          checked: false,
          isRegistered: null,
          message: 'Menunggu pemeriksaan',
        },
      };
    });
    setPage(1);
    void runStagedBatchCheck(rows, 'manual_bulk', false);
  };

  const handleRunAuditDai = (resumeRemaining = false) => {
    if (resumeRemaining && bulkSourceMode === 'audit_dai' && bulkRows.length > 0) {
      void runStagedBatchCheck(bulkRows, 'audit_dai', true);
      return;
    }
    const rows = buildDaiInitialRows(filteredDaiTargets);
    setPage(1);
    void runStagedBatchCheck(rows, 'audit_dai', false);
  };

  const summary = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let pending = 0;
    bulkRows.forEach((r) => {
      if (r.result.isRegistered === true) active++;
      else if (r.result.isRegistered === false) inactive++;
      else pending++;
    });
    return { active, inactive, pending };
  }, [bulkRows]);

  const visibleRows = useMemo(() => {
    const q = resultSearch.trim().toLowerCase();
    return bulkRows.filter((r) => {
      if (resultFilter === 'active' && r.result.isRegistered !== true) return false;
      if (resultFilter === 'inactive' && r.result.isRegistered !== false) return false;
      if (resultFilter === 'pending' && r.result.isRegistered !== null) return false;
      if (!q) return true;
      return (
        r.label.toLowerCase().includes(q) ||
        (r.id || '').toLowerCase().includes(q) ||
        (r.provinsi || '').toLowerCase().includes(q) ||
        (r.kelompok || '').toLowerCase().includes(q) ||
        (r.result.phone || '').toLowerCase().includes(q) ||
        (r.result.name || '').toLowerCase().includes(q)
      );
    });
  }, [bulkRows, resultFilter, resultSearch]);

  const numericPageSize = pageSize === 'ALL' ? Math.max(1, visibleRows.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(visibleRows.length / numericPageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * numericPageSize;
  const paginatedRows =
    pageSize === 'ALL' ? visibleRows : visibleRows.slice(startIdx, startIdx + numericPageSize);

  const progressPct =
    bulkProgress.total > 0 ? Math.min(100, Math.round((bulkProgress.done / bulkProgress.total) * 100)) : 0;

  const manualTokenCount = useMemo(() => {
    const raw = bulkInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return new Set(raw).size;
  }, [bulkInput]);

  const handleExportCsv = () => {
    const header = [
      'No',
      'Nama/Label',
      'ID Dai',
      'Kelompok',
      'Provinsi',
      'Nomor WA',
      'Status WA',
      'Nama Profil WA',
      'Keterangan',
    ];
    const lines = [
      header.join(','),
      ...bulkRows.map((r, i) =>
        [
          i + 1,
          `"${(r.label || '').replace(/"/g, '""')}"`,
          `"${r.id || ''}"`,
          `"${(r.kelompok || '').replace(/"/g, '""')}"`,
          `"${(r.provinsi || '').replace(/"/g, '""')}"`,
          `"${r.result.phone}"`,
          r.result.isRegistered === true
            ? 'AKTIF'
            : r.result.isRegistered === false
              ? 'TIDAK AKTIF'
              : 'BELUM DICEK',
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
              Validasi keaktifan seluruh nomor WA Dai / Daiyah secara bertahap tanpa batas jumlah, lengkap dengan estimasi durasi &amp; rincian per nama.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'audit_dai' as const, label: `Audit Nomor Dai (${filteredDaiTargets.length})`, icon: Users },
              { id: 'single' as const, label: 'Cek Tunggal', icon: PhoneCall },
              { id: 'manual_bulk' as const, label: 'Cek Massal Manual', icon: Search },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMode(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    mode === t.id ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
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

        {/* MODE 2: AUDIT DAI (SELURUH DATA BERTAHAP + ETA) */}
        {mode === 'audit_dai' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <select
                className="input-field text-xs"
                value={daiStatusFilter}
                disabled={checkingBulk}
                onChange={(e) => setDaiStatusFilter(e.target.value as 'Aktif' | 'Semua')}
              >
                <option value="Aktif">Dai / Daiyah Aktif</option>
                <option value="Semua">Semua Status Keaktifan</option>
              </select>
              <select
                className="input-field text-xs"
                value={daiKategoriFilter}
                disabled={checkingBulk}
                onChange={(e) => setDaiKategoriFilter(e.target.value as 'ALL' | 'L' | 'P')}
              >
                <option value="ALL">Semua (Dai &amp; Daiyah)</option>
                <option value="L">Dai (Ikhwan)</option>
                <option value="P">Daiyah (Akhwat)</option>
              </select>
              <select
                className="input-field text-xs"
                value={daiKelompokFilter}
                disabled={checkingBulk}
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
                disabled={checkingBulk}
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

            <div className="rounded-xl border p-3 flex flex-col md:flex-row md:items-center justify-between gap-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
              <div className="space-y-1 text-xs">
                <div style={{ color: 'var(--text-primary)' }}>
                  Total target: <strong>{filteredDaiTargets.length.toLocaleString('id-ID')}</strong> Dai / Daiyah memiliki nomor WA sesuai filter.
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#00a884]" />
                    <span>
                      Estimasi durasi penuh: <strong>± {formatDurationId(estimatedTotalSeconds)}</strong> ({estimatedTotalBatches} tahap × {CHUNK_SIZE} nomor)
                    </span>
                  </span>
                  <span>· Semua nama ditampilkan langsung &amp; status diperbarui real-time per tahap.</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {checkingBulk ? (
                  <button
                    type="button"
                    onClick={handleStopCheck}
                    className="btn-secondary text-xs text-rose-600 border-rose-300"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Hentikan Sementara
                  </button>
                ) : (
                  <>
                    {(wasStopped || (summary.pending > 0 && summary.active + summary.inactive > 0)) &&
                      bulkSourceMode === 'audit_dai' && (
                        <button
                          type="button"
                          onClick={() => handleRunAuditDai(true)}
                          className="btn-secondary text-xs"
                        >
                          <Play className="w-3.5 h-3.5 text-[#00a884]" />
                          Lanjutkan Sisa ({summary.pending})
                        </button>
                      )}
                    <button
                      type="button"
                      disabled={filteredDaiTargets.length === 0}
                      onClick={() => handleRunAuditDai(false)}
                      className="btn-primary text-xs"
                      style={{ backgroundColor: '#00a884', color: '#ffffff' }}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Audit Seluruh {filteredDaiTargets.length.toLocaleString('id-ID')} Nomor WA
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MODE 3: MANUAL BULK */}
        {mode === 'manual_bulk' && (
          <div className="space-y-3">
            <textarea
              rows={4}
              value={bulkInput}
              disabled={checkingBulk}
              onChange={(e) => setBulkInput(e.target.value)}
              placeholder={'Tempel daftar nomor WA tanpa batas (pisahkan per baris atau koma), contoh:\n081234567890\n6285299887766'}
              className="input-field text-xs font-mono"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {manualTokenCount > 0 ? (
                  <>
                    <strong>{manualTokenCount.toLocaleString('id-ID')}</strong> nomor unik · Estimasi durasi{' '}
                    <strong>± {formatDurationId(Math.ceil(manualTokenCount / CHUNK_SIZE) * EST_SEC_PER_BATCH)}</strong>
                  </>
                ) : (
                  'Tempel daftar nomor untuk melihat estimasi durasi.'
                )}
              </span>
              <div className="flex items-center gap-2">
                {checkingBulk ? (
                  <button
                    type="button"
                    onClick={handleStopCheck}
                    className="btn-secondary text-xs text-rose-600"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Hentikan
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!bulkInput.trim()}
                    onClick={handleRunManualBulk}
                    className="btn-primary text-xs"
                    style={{ backgroundColor: '#00a884', color: '#ffffff' }}
                  >
                    <Search className="w-4 h-4" />
                    Cek {manualTokenCount > 0 ? `${manualTokenCount} ` : ''}Nomor WA
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* LIVE PROGRESS BAR + ETA */}
        {(checkingBulk || bulkProgress.total > 0) && (
          <div
            className="rounded-xl border p-3 space-y-2"
            style={{
              borderColor: checkingBulk ? '#00a884' : 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--text-primary)' }}>
                {checkingBulk ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#00a884]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                )}
                <span>
                  {checkingBulk
                    ? `Memeriksa Tahap ${bulkProgress.batchIndex}/${bulkProgress.totalBatches} (${bulkProgress.done.toLocaleString('id-ID')} / ${bulkProgress.total.toLocaleString('id-ID')} nomor · ${progressPct}%)`
                    : wasStopped
                      ? `Dihentikan pada ${bulkProgress.done.toLocaleString('id-ID')} / ${bulkProgress.total.toLocaleString('id-ID')} nomor (${progressPct}%)`
                      : `Selesai memeriksa ${bulkProgress.done.toLocaleString('id-ID')} / ${bulkProgress.total.toLocaleString('id-ID')} nomor (100%)`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                <span>Berjalan: {formatDurationId(bulkProgress.elapsedSec)}</span>
                {checkingBulk && (
                  <span className="text-[#00a884]">
                    Estimasi sisa: ± {formatDurationId(bulkProgress.etaSec)}
                  </span>
                )}
              </div>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
              <div
                className="h-full transition-all duration-300 rounded-full"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: wasStopped ? '#f59e0b' : '#00a884',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* BULK RESULTS TABLE — MENAMPILKAN SELURUH 499 DAI BESERTA NAMA & STATUS */}
      {bulkRows.length > 0 && (
        <div className="surface-card p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setResultFilter('all');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  resultFilter === 'all' ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
                }`}
              >
                Semua ({bulkRows.length.toLocaleString('id-ID')})
              </button>
              <button
                type="button"
                onClick={() => {
                  setResultFilter('active');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  resultFilter === 'active'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'surface-muted text-emerald-700 dark:text-emerald-300'
                }`}
              >
                WA Aktif ({summary.active.toLocaleString('id-ID')})
              </button>
              <button
                type="button"
                onClick={() => {
                  setResultFilter('inactive');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  resultFilter === 'inactive'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'surface-muted text-rose-700 dark:text-rose-300'
                }`}
              >
                Tidak Aktif ({summary.inactive.toLocaleString('id-ID')})
              </button>
              <button
                type="button"
                onClick={() => {
                  setResultFilter('pending');
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                  resultFilter === 'pending'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'surface-muted text-amber-700 dark:text-amber-300'
                }`}
              >
                Belum Dicek ({summary.pending.toLocaleString('id-ID')})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-60" />
                <input
                  type="text"
                  value={resultSearch}
                  onChange={(e) => {
                    setResultSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari nama, ID, provinsi, WA..."
                  className="input-field pl-8 py-1.5 text-xs w-full"
                />
              </div>
              <select
                className="input-field py-1.5 text-xs w-auto"
                value={String(pageSize)}
                onChange={(e) => {
                  const val = e.target.value;
                  setPageSize(val === 'ALL' ? 'ALL' : Number(val));
                  setPage(1);
                }}
              >
                <option value="25">25 / halaman</option>
                <option value="50">50 / halaman</option>
                <option value="100">100 / halaman</option>
                <option value="ALL">Tampilkan Semua ({visibleRows.length})</option>
              </select>
              <button type="button" onClick={handleExportCsv} className="btn-secondary text-xs py-1.5">
                <Download className="w-3.5 h-3.5" />
                Unduh CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[520px] rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
            <table className="w-full text-xs">
              <thead className="sticky top-0 z-10" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th className="text-center px-2.5 py-2.5 font-semibold w-11">No.</th>
                  <th className="text-left px-3 py-2.5 font-semibold">Nama Dai / Daiyah</th>
                  <th className="text-left px-3 py-2.5 font-semibold">Kelompok &amp; Provinsi</th>
                  <th className="text-left px-3 py-2.5 font-semibold">Nomor WA</th>
                  <th className="text-left px-3 py-2.5 font-semibold">Status WA</th>
                  <th className="text-left px-3 py-2.5 font-semibold">Info WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      Tidak ada nomor yang cocok dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((row, idx) => (
                    <tr key={row.rowKey}>
                      <td className="px-2.5 py-2 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {startIdx + idx + 1}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {row.label}
                        </div>
                        {row.id && (
                          <div className="font-mono text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                            {row.id}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="text-[11px] font-medium" style={{ color: 'var(--text-primary)' }}>
                          {row.kelompok || '—'}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {row.provinsi || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono whitespace-nowrap">{row.result.phone}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.state === 'checking' ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: 'var(--semantic-info-bg)',
                              color: 'var(--semantic-info-text)',
                            }}
                          >
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Memeriksa...
                          </span>
                        ) : row.result.isRegistered === true ? (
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
                  ))
                )}
              </tbody>
            </table>
          </div>

          {pageSize !== 'ALL' && totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
              <span style={{ color: 'var(--text-muted)' }}>
                Menampilkan {startIdx + 1}–{Math.min(startIdx + numericPageSize, visibleRows.length)} dari{' '}
                {visibleRows.length.toLocaleString('id-ID')} nomor
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary text-xs py-1 px-2.5 disabled:opacity-50"
                >
                  Sebelumnya
                </button>
                <span className="px-2 font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  Hal. {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="btn-secondary text-xs py-1 px-2.5 disabled:opacity-50"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
