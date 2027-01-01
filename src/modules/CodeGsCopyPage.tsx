import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Braces,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  HardDrive,
  Hash,
  Layers,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import codeGsRaw from '../../Code.gs?raw';
import { formatNumberId } from '../utils/formatters';

interface CodeGsCopyPageProps {
  onExitToMain?: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace('.', ',')} KB`;
  return `${(kb / 1024).toFixed(2).replace('.', ',')} MB`;
}

function computeFastHashHex(text: string): string {
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const combined = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return combined.toString(16).toUpperCase().padStart(12, '0').slice(0, 12);
}

export const CodeGsCopyPage: React.FC<CodeGsCopyPageProps> = ({ onExitToMain }) => {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [lastCopiedAt, setLastCopiedAt] = useState('');

  const stats = useMemo(() => {
    const normalized = codeGsRaw.replace(/\r\n/g, '\n');
    const lines = normalized.split('\n');
    const totalLines = lines.length;
    let nonEmptyLines = 0;
    let commentLines = 0;
    let inBlockComment = false;

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;
      nonEmptyLines++;
      if (inBlockComment) {
        commentLines++;
        if (trimmed.includes('*/')) inBlockComment = false;
      } else if (trimmed.startsWith('//')) {
        commentLines++;
      } else if (trimmed.startsWith('/*')) {
        commentLines++;
        if (!trimmed.includes('*/')) inBlockComment = true;
      }
    }

    const codeLines = Math.max(0, nonEmptyLines - commentLines);
    const totalChars = codeGsRaw.length;
    const totalBytes = new Blob([codeGsRaw]).size;

    const fnMatches = codeGsRaw.match(/(?:^|\n)\s*function\s+([A-Za-z0-9_$]+)\s*\(/g) || [];
    const totalFunctions = fnMatches.length;

    const publicFunctions = fnMatches.filter((m) => {
      const nameMatch = m.match(/function\s+([A-Za-z0-9_$]+)/);
      return nameMatch ? !nameMatch[1].endsWith('_') : false;
    }).length;
    const helperFunctions = Math.max(0, totalFunctions - publicFunctions);

    const actionMatches = new Set<string>();
    const actionRegex = /action\s*===\s*['"]([A-Za-z0-9_-]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = actionRegex.exec(codeGsRaw)) !== null) {
      actionMatches.add(m[1]);
    }

    const hasDoGet = /\bfunction\s+doGet\s*\(/.test(codeGsRaw);
    const hasDoPost = /\bfunction\s+doPost\s*\(/.test(codeGsRaw);
    const hasSetupSheets = /\bfunction\s+setupSheets\s*\(/.test(codeGsRaw);

    const checksum = computeFastHashHex(codeGsRaw);

    return {
      totalLines,
      nonEmptyLines,
      codeLines,
      commentLines,
      totalChars,
      totalBytes,
      totalFunctions,
      publicFunctions,
      helperFunctions,
      totalEndpoints: actionMatches.size,
      hasDoGet,
      hasDoPost,
      hasSetupSheets,
      checksum,
    };
  }, []);

  const handleCopy = async () => {
    setCopyError('');
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(codeGsRaw);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      setCopied(true);
      setLastCopiedAt(
        new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      window.setTimeout(() => setCopied(false), 3500);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = codeGsRaw;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('execCommand copy failed');
        setCopied(true);
        setLastCopiedAt(
          new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
        window.setTimeout(() => setCopied(false), 3500);
      } catch {
        setCopyError('Gagal menyalin otomatis. Gunakan tombol Unduh Code.gs di sebelah kanan.');
      }
    }
  };

  const handleDownload = () => {
    const blob = new Blob([codeGsRaw], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const buildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '-';

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="w-full max-w-2xl space-y-4">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          {onExitToMain ? (
            <button
              type="button"
              onClick={onExitToMain}
              className="btn-secondary !min-h-0 h-9 px-3 text-xs font-bold"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Portal</span>
            </button>
          ) : (
            <span />
          )}
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-mono font-bold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Hash className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
            <span>ID: {stats.checksum}</span>
          </span>
        </div>

        {/* Main Card */}
        <div className="surface-card p-5 sm:p-7 space-y-6">
          {/* Header */}
          <div className="flex items-start gap-3.5">
            <div
              className="h-12 w-12 shrink-0 rounded-2xl flex items-center justify-center border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent-primary)',
              }}
            >
              <FileCode2 className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className="text-lg sm:text-xl font-extrabold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Code.gs — Google Apps Script
                </h1>
                <span
                  className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.14)',
                    color: '#047857',
                  }}
                >
                  Siap Salin
                </span>
              </div>
              <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                Salin seluruh kode backend SAPADAI terbaru ke clipboard untuk ditempel pada Editor Apps Script, lalu pilih{' '}
                <strong>Deploy &rarr; Versi Baru</strong>.
              </p>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="btn-primary flex-1 h-12 px-5 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2.5 cursor-pointer shadow-sm transition-all"
            >
              {copied ? (
                <>
                  <Check className="h-5 w-5" />
                  <span>Berhasil Disalin ke Clipboard!</span>
                </>
              ) : (
                <>
                  <Copy className="h-5 w-5" />
                  <span>Salin Seluruh Code.gs</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="btn-secondary h-12 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
              title="Unduh file Code.gs"
            >
              <Download className="h-4 w-4" />
              <span>Unduh .gs</span>
            </button>
          </div>

          {lastCopiedAt && (
            <div
              className="rounded-xl border px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold"
              style={{
                backgroundColor: 'rgba(16, 185, 129, 0.10)',
                borderColor: 'rgba(16, 185, 129, 0.32)',
                color: '#047857',
              }}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                Tersalin penuh ({formatNumberId(stats.totalLines)} baris · {formatNumberId(stats.totalChars)} karakter) pada pukul {lastCopiedAt}.
              </span>
            </div>
          )}

          {copyError && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.10)',
                borderColor: 'rgba(239, 68, 68, 0.32)',
                color: '#b91c1c',
              }}
            >
              {copyError}
            </div>
          )}

          {/* Rekap Statistik */}
          <div className="space-y-2.5">
            <h2
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Rekap Struktur &amp; Statistik Code.gs
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div
                className="rounded-xl border p-3.5 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>Total Baris</span>
                  <FileText className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                </div>
                <div className="text-xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatNumberId(stats.totalLines)}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {formatNumberId(stats.codeLines)} kode · {formatNumberId(stats.commentLines)} komentar
                </div>
              </div>

              <div
                className="rounded-xl border p-3.5 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>Total Karakter</span>
                  <Layers className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                </div>
                <div className="text-xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatNumberId(stats.totalChars)}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {formatNumberId(stats.nonEmptyLines)} baris aktif
                </div>
              </div>

              <div
                className="rounded-xl border p-3.5 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>Ukuran File</span>
                  <HardDrive className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                </div>
                <div className="text-xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatFileSize(stats.totalBytes)}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {formatNumberId(stats.totalBytes)} byte (UTF-8)
                </div>
              </div>

              <div
                className="rounded-xl border p-3.5 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>Total Function</span>
                  <Braces className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                </div>
                <div className="text-xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatNumberId(stats.totalFunctions)}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {formatNumberId(stats.publicFunctions)} publik · {formatNumberId(stats.helperFunctions)} internal
                </div>
              </div>

              <div
                className="rounded-xl border p-3.5 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>API Action</span>
                  <Terminal className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                </div>
                <div className="text-xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatNumberId(stats.totalEndpoints)}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Rute GET &amp; POST unik
                </div>
              </div>

              <div
                className="rounded-xl border p-3.5 space-y-1"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>Entry &amp; Build</span>
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="text-xs font-extrabold leading-snug pt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {[
                    stats.hasDoGet ? 'doGet' : null,
                    stats.hasDoPost ? 'doPost' : null,
                    stats.hasSetupSheets ? 'setupSheets' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '-'}
                </div>
                <div className="text-[10px] font-mono truncate" style={{ color: 'var(--text-muted)' }}>
                  Build {buildId}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CodeGsCopyPage;
