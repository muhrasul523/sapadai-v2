import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppModal } from './AppModal';
import { SmartLoader } from './SmartLoader';
import { apiService } from '../services/apiService';
import type {
  HistoricalArchiveRecord,
  KinerjaScoringConfig,
  UserAccount,
} from '../types/sapadai';
import { formatNumberId, formatRupiah } from '../utils/formatters';
import {
  downloadHistoricalArchiveTemplate,
  exportHistoricalArchiveToExcel,
  parseHistoricalArchiveExcelFile,
  type ParsedHistoricalExcelResult,
} from '../utils/historicalArchiveHelpers';
import { formatScoreId } from '../utils/kinerjaScoring';

interface HistoricalArchiveImportModalProps {
  open: boolean;
  onClose: () => void;
  users: UserAccount[];
  scoringConfig: KinerjaScoringConfig;
  existingRecords: HistoricalArchiveRecord[];
  actor: { actorId: string; actorName: string; actorRole: string };
  onReloadArchive: () => Promise<void>;
  onToast: (msg: string) => void;
}

const UPLOAD_CHUNK_SIZE = 250;

export const HistoricalArchiveImportModal: React.FC<HistoricalArchiveImportModalProps> = ({
  open,
  onClose,
  users,
  scoringConfig,
  existingRecords,
  actor,
  onReloadArchive,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'import' | 'manage'>('import');
  const [parsing, setParsing] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parseResult, setParseResult] = useState<ParsedHistoricalExcelResult | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'ALL' | 'VALID' | 'ERROR'>('ALL');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    done: number;
    total: number;
    inserted: number;
    updated: number;
  } | null>(null);
  const [confirmDeleteYear, setConfirmDeleteYear] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const yearSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        year: string;
        count: number;
        daiSet: Set<string>;
        monthSet: Set<string>;
        totalKafalah: number;
      }
    >();
    existingRecords.forEach((rec) => {
      const yr = String(rec.bulanYm || '').slice(0, 4);
      if (!/^\d{4}$/.test(yr)) return;
      let entry = map.get(yr);
      if (!entry) {
        entry = {
          year: yr,
          count: 0,
          daiSet: new Set(),
          monthSet: new Set(),
          totalKafalah: 0,
        };
        map.set(yr, entry);
      }
      entry.count += 1;
      entry.daiSet.add(rec.daiId);
      entry.monthSet.add(rec.bulanYm);
      entry.totalKafalah += Number(rec.totalKafalah || 0);
    });
    return Array.from(map.values()).sort((a, b) => b.year.localeCompare(a.year));
  }, [existingRecords]);

  const filteredPreviewRows = useMemo(() => {
    if (!parseResult) return [];
    if (previewFilter === 'VALID') return parseResult.rows.filter((r) => r.valid);
    if (previewFilter === 'ERROR') return parseResult.rows.filter((r) => !r.valid);
    return parseResult.rows;
  }, [parseResult, previewFilter]);

  const handleFilePick = async (file: File | null) => {
    if (!file) return;
    setParsing(true);
    setSelectedFileName(file.name);
    setParseResult(null);
    setUploadProgress(null);
    try {
      const res = await parseHistoricalArchiveExcelFile({
        file,
        users,
        existingRecords,
        scoringConfig,
      });
      setParseResult(res);
      if (res.rows.length === 0) {
        onToast('Tidak ditemukan baris data di file Excel yang dipilih.');
      }
    } catch (err) {
      onToast(
        err instanceof Error
          ? `Gagal membaca file Excel: ${err.message}`
          : 'Gagal membaca file Excel.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleUploadValidRows = async () => {
    if (!parseResult || parseResult.validCount === 0) return;
    const validRows = parseResult.rows.filter((r) => r.valid).map((r) => r.record);
    setUploading(true);
    let inserted = 0;
    let updated = 0;
    let done = 0;
    setUploadProgress({ done: 0, total: validRows.length, inserted: 0, updated: 0 });

    try {
      for (let i = 0; i < validRows.length; i += UPLOAD_CHUNK_SIZE) {
        const chunk = validRows.slice(i, i + UPLOAD_CHUNK_SIZE);
        const res = await apiService.saveHistoricalArchiveBatch(chunk, actor);
        if (!res.ok) {
          onToast(res.error || 'Gagal menyimpan sebagian batch arsip historis.');
          return;
        }
        inserted += res.inserted || 0;
        updated += res.updated || 0;
        done = Math.min(validRows.length, i + chunk.length);
        setUploadProgress({ done, total: validRows.length, inserted, updated });
      }
      await onReloadArchive();
      onToast(
        `Arsip historis tersimpan: ${formatNumberId(inserted)} baru, ${formatNumberId(updated)} diperbarui.`
      );
      setParseResult(null);
      setSelectedFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setActiveTab('manage');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteYear = async (year: string) => {
    setDeletingKey(year);
    try {
      const res = await apiService.deleteHistoricalArchive({ year }, actor);
      if (res.ok) {
        await onReloadArchive();
        onToast(`Berhasil menghapus ${formatNumberId(res.removed || 0)} baris arsip tahun ${year}.`);
        setConfirmDeleteYear(null);
      } else {
        onToast(res.error || 'Gagal menghapus arsip.');
      }
    } finally {
      setDeletingKey(null);
    }
  };

  return (
    <AppModal
      open={open}
      onClose={() => {
        if (!uploading) onClose();
      }}
      title="Arsip Historis Kinerja & Kafalah (2023–2025+)"
      subtitle="Impor capaian kinerja, status laporan, dan total kafalah historis via Excel tanpa mengganggu data & rumus aktif."
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-4 text-xs">
        {/* Tabs */}
        <div
          className="inline-flex items-center rounded-xl border p-1 gap-1"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`px-3.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'import' ? 'shadow-sm' : ''
            }`}
            style={
              activeTab === 'import'
                ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Template &amp; Upload Excel</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('manage')}
            className={`px-3.5 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'manage' ? 'shadow-sm' : ''
            }`}
            style={
              activeTab === 'manage'
                ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }
                : { color: 'var(--text-secondary)' }
            }
          >
            <Archive className="h-3.5 w-3.5" />
            <span>Arsip Tersimpan ({formatNumberId(existingRecords.length)})</span>
          </button>
        </div>

        {/* ================================================================
            TAB 1: TEMPLATE & UPLOAD EXCEL
            ================================================================ */}
        {activeTab === 'import' && (
          <div className="space-y-4">
            {/* Info Banner */}
            <div
              className="rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-primary)',
                color: 'var(--text-primary)',
              }}
            >
              <CheckCircle2
                className="h-4 w-4 shrink-0 mt-0.5"
                style={{ color: 'var(--accent-primary)' }}
              />
              <div className="space-y-0.5 leading-relaxed">
                <div className="font-bold">Aman &amp; Terpisah dari Data Aktif</div>
                <p style={{ color: 'var(--text-secondary)' }}>
                  Arsip disimpan di sheet terpisah (<span className="font-mono-code font-semibold">16_Arsip_Historis</span>).
                  <strong> Nilai Kinerja &amp; Level</strong> dihitung otomatis dari capaian indikator dengan rumus bobot aktif, sedangkan{' '}
                  <strong>Total Kafalah</strong> ditampilkan apa adanya sesuai Excel. Dai yang baru mulai di 2024/2025 cukup diisi pada bulan-bulan yang ada datanya saja.
                </p>
              </div>
            </div>

            {/* Step 1 & Step 2 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Step 1: Download Template */}
              <div
                className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    <span
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black text-white"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    >
                      1
                    </span>
                    <span>Unduh Template Excel Arsip Historis</span>
                  </div>
                  <p style={{ color: 'var(--text-secondary)' }}>
                    Sudah dilengkapi kolom lengkap (Waktu Berkantor, Halaqah Tarbiyah, Halaqah Qur&apos;an gabungan Tahsin &amp; Dirosa, Khotbah, Dakwah Umum, Silaturahmi Int/Eks, Sharing Dai, Status Laporan, Total Kafalah) serta sheet <strong>Referensi ID &amp; Nama Dai</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    downloadHistoricalArchiveTemplate(users);
                    onToast('Template Excel Arsip Historis berhasil diunduh.');
                  }}
                  className="btn-secondary !min-h-0 h-9 px-3.5 text-xs font-bold self-start"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Template (.xlsx)</span>
                </button>
              </div>

              {/* Step 2: Upload Excel */}
              <div
                className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    <span
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black text-white"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    >
                      2
                    </span>
                    <span>Unggah File Excel untuk Pratinjau</span>
                  </div>
                  <p style={{ color: 'var(--text-secondary)' }}>
                    Bisa unggah per tahun (mis. 2023 dulu, lalu 2024 &amp; 2025) atau sekaligus. Data dengan ID Dai &amp; periode yang sama akan otomatis diperbarui.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => void handleFilePick(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    disabled={parsing || uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-primary !min-h-0 h-9 px-3.5 text-xs font-bold disabled:opacity-60"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>{parsing ? 'Membaca Excel...' : 'Pilih File Excel'}</span>
                  </button>
                  {selectedFileName && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold max-w-[210px] truncate"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span className="truncate">{selectedFileName}</span>
                      {!uploading && (
                        <button
                          type="button"
                          onClick={() => {
                            setParseResult(null);
                            setSelectedFileName('');
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="cursor-pointer opacity-70 hover:opacity-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {parsing && (
              <div className="rounded-xl border p-6 flex items-center justify-center" style={{ borderColor: 'var(--border-subtle)' }}>
                <SmartLoader inline label="Membaca & memvalidasi baris Excel..." />
              </div>
            )}

            {/* Preview Results */}
            {parseResult && (
              <div className="space-y-3">
                {/* Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                    <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Total Baris</div>
                    <div className="text-base font-black tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {formatNumberId(parseResult.rows.length)}
                    </div>
                  </div>
                  <div className="rounded-xl border p-2.5" style={{ borderColor: 'rgba(16,185,129,0.35)', backgroundColor: 'rgba(16,185,129,0.08)' }}>
                    <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Siap Disimpan</div>
                    <div className="text-base font-black tabular-nums mt-0.5 text-emerald-700 dark:text-emerald-400">
                      {formatNumberId(parseResult.validCount)}
                    </div>
                  </div>
                  <div className="rounded-xl border p-2.5" style={{ borderColor: 'rgba(14,165,233,0.35)', backgroundColor: 'rgba(14,165,233,0.08)' }}>
                    <div className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-400">Timpa Arsip Lama</div>
                    <div className="text-base font-black tabular-nums mt-0.5 text-sky-700 dark:text-sky-400">
                      {formatNumberId(parseResult.overwriteCount)}
                    </div>
                  </div>
                  <div className="rounded-xl border p-2.5" style={{ borderColor: parseResult.errorCount > 0 ? 'rgba(244,63,94,0.35)' : 'var(--border-subtle)', backgroundColor: parseResult.errorCount > 0 ? 'rgba(244,63,94,0.08)' : 'var(--bg-surface)' }}>
                    <div className="text-[10px] font-bold uppercase" style={{ color: parseResult.errorCount > 0 ? '#be123c' : 'var(--text-muted)' }}>Perlu Perbaikan</div>
                    <div className="text-base font-black tabular-nums mt-0.5" style={{ color: parseResult.errorCount > 0 ? '#be123c' : 'var(--text-primary)' }}>
                      {formatNumberId(parseResult.errorCount)}
                    </div>
                  </div>
                </div>

                {/* Progress Bar during Upload */}
                {uploadProgress && (
                  <div className="rounded-xl border p-3 space-y-1.5" style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--accent-soft)' }}>
                    <div className="flex items-center justify-between font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                      <span>Mengunggah Arsip Historis ke Server...</span>
                      <span className="tabular-nums">
                        {formatNumberId(uploadProgress.done)} / {formatNumberId(uploadProgress.total)} baris
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${Math.round((uploadProgress.done / Math.max(1, uploadProgress.total)) * 100)}%`,
                          backgroundColor: 'var(--accent-primary)',
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Filter + Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 rounded-lg border p-0.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                    {(
                      [
                        { id: 'ALL', label: `Semua (${parseResult.rows.length})` },
                        { id: 'VALID', label: `Valid (${parseResult.validCount})` },
                        { id: 'ERROR', label: `Error (${parseResult.errorCount})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPreviewFilter(f.id)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer"
                        style={
                          previewFilter === f.id
                            ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }
                            : { color: 'var(--text-secondary)' }
                        }
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={uploading || parseResult.validCount === 0}
                    onClick={() => void handleUploadValidRows()}
                    className="btn-primary !min-h-0 h-9 px-4 text-xs font-bold disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {uploading
                        ? 'Menyimpan...'
                        : `Simpan ${formatNumberId(parseResult.validCount)} Baris Valid`}
                    </span>
                  </button>
                </div>

                {/* Preview Table (capped to first 200 rows for fast rendering) */}
                <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 z-10">
                        <tr
                          className="text-[10px] font-bold uppercase border-b"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <th className="py-2 px-2.5">Baris</th>
                          <th className="py-2 px-2.5">ID &amp; Nama Dai</th>
                          <th className="py-2 px-2.5">Periode</th>
                          <th className="py-2 px-2.5">Status</th>
                          <th className="py-2 px-2.5 text-right">Pratinjau Nilai</th>
                          <th className="py-2 px-2.5 text-right">Total Kafalah</th>
                          <th className="py-2 px-2.5">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                        {filteredPreviewRows.slice(0, 200).map((row) => (
                          <tr
                            key={`${row.rowNum}-${row.record.id}`}
                            style={{
                              backgroundColor: row.valid ? 'var(--bg-surface)' : 'rgba(244,63,94,0.06)',
                            }}
                          >
                            <td className="py-1.5 px-2.5 font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              #{row.rowNum}
                            </td>
                            <td className="py-1.5 px-2.5">
                              <div className="font-bold text-[11px]" style={{ color: 'var(--text-primary)' }}>
                                {row.record.namaDai || '-'}
                              </div>
                              <div className="text-[10px] font-mono-code" style={{ color: 'var(--text-muted)' }}>
                                {row.record.daiId || '-'}
                                {row.matchedBy === 'nama' ? ' · cocok via nama' : ''}
                              </div>
                            </td>
                            <td className="py-1.5 px-2.5 font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                              {row.record.bulanLaporan || row.record.bulanYm || '-'}
                            </td>
                            <td className="py-1.5 px-2.5 whitespace-nowrap">
                              <span
                                className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                                style={{
                                  backgroundColor:
                                    row.record.statusLaporan === 'Diterima'
                                      ? 'rgba(16,185,129,0.14)'
                                      : row.record.statusLaporan === 'Ditolak'
                                        ? 'rgba(244,63,94,0.14)'
                                        : 'rgba(245,158,11,0.14)',
                                  color:
                                    row.record.statusLaporan === 'Diterima'
                                      ? '#047857'
                                      : row.record.statusLaporan === 'Ditolak'
                                        ? '#be123c'
                                        : '#b45309',
                                }}
                              >
                                {row.record.statusLaporan}
                              </span>
                            </td>
                            <td className="py-1.5 px-2.5 text-right tabular-nums whitespace-nowrap font-bold" style={{ color: 'var(--text-primary)' }}>
                              {row.valid && row.record.statusLaporan !== 'Belum Lapor'
                                ? `${formatScoreId(row.previewScore)} (${row.previewLevelName})`
                                : '-'}
                            </td>
                            <td className="py-1.5 px-2.5 text-right tabular-nums whitespace-nowrap font-bold text-emerald-700 dark:text-emerald-400">
                              {formatRupiah(row.record.totalKafalah)}
                            </td>
                            <td className="py-1.5 px-2.5 text-[11px]">
                              {row.valid ? (
                                <span
                                  className="font-bold"
                                  style={{ color: row.isOverwrite ? '#0369a1' : '#047857' }}
                                >
                                  {row.isOverwrite ? 'Timpa arsip lama' : 'Baru'}
                                </span>
                              ) : (
                                <span className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                                  <AlertCircle className="h-3 w-3 shrink-0" />
                                  <span>{row.error}</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {filteredPreviewRows.length > 200 && (
                    <div
                      className="px-3 py-1.5 text-[11px] border-t"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-muted)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      Menampilkan 200 dari {formatNumberId(filteredPreviewRows.length)} baris pratinjau. Seluruh {formatNumberId(parseResult.validCount)} baris valid tetap akan disimpan saat tombol Simpan diklik.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================
            TAB 2: KELOLA ARSIP TERSIMPAN PER TAHUN
            ================================================================ */}
        {activeTab === 'manage' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Total tersimpan: <strong style={{ color: 'var(--text-primary)' }}>{formatNumberId(existingRecords.length)}</strong> baris arsip dari{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{yearSummaries.length}</strong> tahun.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void onReloadArchive()}
                  className="btn-secondary !min-h-0 h-8 px-3 text-[11px] font-bold"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Segarkan</span>
                </button>
                {existingRecords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => exportHistoricalArchiveToExcel(existingRecords, users, scoringConfig)}
                    className="btn-secondary !min-h-0 h-8 px-3 text-[11px] font-bold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh Semua Excel</span>
                  </button>
                )}
              </div>
            </div>

            {yearSummaries.length === 0 ? (
              <div
                className="rounded-2xl border p-8 text-center space-y-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <Archive className="h-8 w-8 mx-auto opacity-40" style={{ color: 'var(--text-muted)' }} />
                <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                  Belum Ada Data Arsip Historis
                </div>
                <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                  Unduh template Excel di tab <strong>Template &amp; Upload Excel</strong> untuk mulai memasukkan data tahun 2023, 2024, atau 2025.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr
                      className="text-[10px] font-bold uppercase border-b"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <th className="py-2.5 px-3">Tahun</th>
                      <th className="py-2.5 px-3 text-right">Jumlah Data</th>
                      <th className="py-2.5 px-3 text-right">Dai Unik</th>
                      <th className="py-2.5 px-3 text-right">Jumlah Bulan</th>
                      <th className="py-2.5 px-3 text-right">Total Kafalah Arsip</th>
                      <th className="py-2.5 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {yearSummaries.map((ys) => (
                      <tr key={ys.year} style={{ backgroundColor: 'var(--bg-surface)' }}>
                        <td className="py-2.5 px-3 font-extrabold text-sm" style={{ color: 'var(--text-primary)' }}>
                          Tahun {ys.year}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-bold" style={{ color: 'var(--text-primary)' }}>
                          {formatNumberId(ys.count)} baris
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {formatNumberId(ys.daiSet.size)} Dai
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {ys.monthSet.size} bln
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(ys.totalKafalah)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {confirmDeleteYear === ys.year ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingKey === ys.year}
                                onClick={() => void handleDeleteYear(ys.year)}
                                className="rounded-lg bg-rose-600 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                              >
                                {deletingKey === ys.year ? 'Menghapus...' : 'Ya, Hapus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteYear(null)}
                                className="btn-secondary !min-h-0 h-7 px-2 text-[11px]"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  exportHistoricalArchiveToExcel(
                                    existingRecords.filter((r) => r.bulanYm.startsWith(`${ys.year}-`)),
                                    users,
                                    scoringConfig
                                  )
                                }
                                className="btn-secondary !min-h-0 h-7 px-2.5 text-[11px] font-bold"
                              >
                                <Download className="h-3 w-3" />
                                <span>Excel</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteYear(ys.year)}
                                className="rounded-lg border px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                style={{ borderColor: 'rgba(244,63,94,0.35)' }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </AppModal>
  );
};
