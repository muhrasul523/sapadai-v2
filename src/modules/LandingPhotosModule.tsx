import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckSquare,
  Edit3,
  Eye,
  ImagePlus,
  Images,
  ListOrdered,
  Shuffle,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { ImageCropperModal } from '../components/ImageCropperModal';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { SmartLoader } from '../components/SmartLoader';
import type {
  AuthRole,
  LandingPhotoItem,
  LandingPhotosConfig,
  UserAccount,
} from '../types/sapadai';
import { formatDateId } from '../utils/formatters';
import { getDirectDriveLink } from '../utils/profileHelpers';

export const DEFAULT_LANDING_PHOTOS_CONFIG: LandingPhotosConfig = {
  mode: 'sequential',
  intervalSec: 5,
};

interface LandingPhotosModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  photos: LandingPhotoItem[];
  config?: LandingPhotosConfig;
  isLoading?: boolean;
  onUploadPhoto: (payload: {
    base64: string;
    fileName: string;
    caption: string;
    active: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdatePhotos: (photos: LandingPhotoItem[]) => Promise<{ ok: boolean; error?: string }>;
  onDeletePhoto: (photoId: string) => Promise<{ ok: boolean; error?: string }>;
  onSaveConfig: (config: LandingPhotosConfig) => Promise<{ ok: boolean; error?: string }>;
  onToast: (msg: string) => void;
}

export const LandingPhotosModule: React.FC<LandingPhotosModuleProps> = ({
  role,
  photos,
  config = DEFAULT_LANDING_PHOTOS_CONFIG,
  isLoading = false,
  onUploadPhoto,
  onUpdatePhotos,
  onDeletePhoto,
  onSaveConfig,
  onToast,
}) => {
  const canManage = role === 'super_admin' || role === 'admin' || role === 'admin_muslimah';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [modeDraft, setModeDraft] = useState<'sequential' | 'random'>(config.mode || 'sequential');
  const [intervalDraft, setIntervalDraft] = useState<number>(config.intervalSec || 5);
  const [configSaveState, setConfigSaveState] = useState<SaveVisualState>('idle');

  // Upload + Cropper states
  const [rawImageSrc, setRawImageSrc] = useState('');
  const [rawFileName, setRawFileName] = useState('');
  const [cropperOpen, setCropperOpen] = useState(false);
  const [croppedDataUrl, setCroppedDataUrl] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadActive, setUploadActive] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Edit caption, preview & delete states
  const [editingPhoto, setEditingPhoto] = useState<LandingPhotoItem | null>(null);
  const [captionSaveState, setCaptionSaveState] = useState<SaveVisualState>('idle');
  const [previewPhoto, setPreviewPhoto] = useState<LandingPhotoItem | null>(null);
  const [deletingPhoto, setDeletingPhoto] = useState<LandingPhotoItem | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const sortedPhotos = useMemo(() => {
    return [...photos].sort((a, b) => (a.urutan || 9999) - (b.urutan || 9999));
  }, [photos]);

  const activeCount = sortedPhotos.filter((p) => p.active).length;

  const handleSelectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast('Hanya file gambar (JPG, PNG, atau WEBP) yang dapat diunggah.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      onToast('Ukuran gambar maksimal 12 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      setRawImageSrc(result);
      setRawFileName(file.name);
      setCropperOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleCropDone = (dataUrl: string) => {
    setCroppedDataUrl(dataUrl);
    setCropperOpen(false);
    setRawImageSrc('');
  };

  const handleConfirmUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!croppedDataUrl) return;
    setUploading(true);
    try {
      const res = await onUploadPhoto({
        base64: croppedDataUrl,
        fileName: rawFileName || `landing_${Date.now()}.jpg`,
        caption: uploadCaption.trim(),
        active: uploadActive,
      });
      if (res.ok) {
        setCroppedDataUrl('');
        setUploadCaption('');
        setUploadActive(true);
        setRawFileName('');
        onToast('Foto Landing Page berhasil diunggah dan disimpan.');
      } else {
        onToast(res.error || 'Gagal mengunggah foto Landing Page.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSaveDisplayConfig = async () => {
    setConfigSaveState('saving');
    try {
      const res = await onSaveConfig({
        mode: modeDraft,
        intervalSec: Math.max(3, Math.min(30, Number(intervalDraft) || 5)),
      });
      if (res.ok) {
        setConfigSaveState('saved');
        onToast('Pengaturan tampilan foto Landing Page berhasil disimpan.');
        window.setTimeout(() => setConfigSaveState('idle'), 900);
      } else {
        setConfigSaveState('idle');
        onToast(res.error || 'Gagal menyimpan pengaturan tampilan.');
      }
    } catch {
      setConfigSaveState('idle');
    }
  };

  const handleToggleActive = async (photo: LandingPhotoItem) => {
    setBusyAction(true);
    try {
      const nextList = sortedPhotos.map((p, idx) => ({
        ...p,
        urutan: idx + 1,
        active: p.id === photo.id ? !p.active : p.active,
      }));
      const res = await onUpdatePhotos(nextList);
      if (res.ok) {
        onToast(
          !photo.active
            ? 'Foto diaktifkan untuk tampil di Landing Page.'
            : 'Foto dinonaktifkan dari Landing Page.'
        );
      } else {
        onToast(res.error || 'Gagal mengubah status tampil foto.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleBulkActive = async (targetActive: boolean) => {
    if (sortedPhotos.length === 0) return;
    setBusyAction(true);
    try {
      const nextList = sortedPhotos.map((p, idx) => ({
        ...p,
        urutan: idx + 1,
        active: targetActive,
      }));
      const res = await onUpdatePhotos(nextList);
      if (res.ok) {
        onToast(
          targetActive
            ? 'Semua foto diaktifkan di Landing Page.'
            : 'Semua foto dinonaktifkan dari Landing Page.'
        );
      } else {
        onToast(res.error || 'Gagal memperbarui status foto.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleMovePhoto = async (photoId: string, direction: -1 | 1) => {
    const idx = sortedPhotos.findIndex((p) => p.id === photoId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= sortedPhotos.length) return;
    const reordered = [...sortedPhotos];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    const numbered = reordered.map((p, i) => ({ ...p, urutan: i + 1 }));

    setBusyAction(true);
    try {
      const res = await onUpdatePhotos(numbered);
      if (res.ok) {
        onToast('Urutan foto Landing Page diperbarui.');
      } else {
        onToast(res.error || 'Gagal memperbarui urutan foto.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveCaption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPhoto) return;
    setCaptionSaveState('saving');
    try {
      const nextList = sortedPhotos.map((p, idx) => ({
        ...p,
        urutan: idx + 1,
        caption: p.id === editingPhoto.id ? editingPhoto.caption.trim() : p.caption,
      }));
      const res = await onUpdatePhotos(nextList);
      if (res.ok) {
        setCaptionSaveState('saved');
        onToast('Keterangan foto berhasil diperbarui.');
        window.setTimeout(() => {
          setCaptionSaveState('idle');
          setEditingPhoto(null);
        }, 420);
      } else {
        setCaptionSaveState('idle');
        onToast(res.error || 'Gagal memperbarui keterangan foto.');
      }
    } catch {
      setCaptionSaveState('idle');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPhoto) return;
    setBusyAction(true);
    try {
      const res = await onDeletePhoto(deletingPhoto.id);
      if (res.ok) {
        onToast('Foto berhasil dihapus.');
        setDeletingPhoto(null);
      } else {
        onToast(res.error || 'Gagal menghapus foto.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  if (!canManage) {
    return (
      <div className="surface-card p-8 text-center">
        <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          Akses Terbatas
        </p>
        <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
          Menu pengelolaan foto Landing Page hanya dapat diakses oleh Pengelola.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Foto Landing Page
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Unggah banyak foto kegiatan dakwah dengan pemotongan presisi (16:10), pilih foto yang aktif ditampilkan, dan atur mode putar berurutan atau acak.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleSelectFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <ImagePlus className="h-4 w-4 shrink-0" />
            <span>Unggah Foto Baru</span>
          </button>
        </div>
      </div>

      {/* Pengaturan Mode Tampilan Slideshow */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Images className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>Pengaturan Tampilan Slideshow</span>
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Saat ini <strong className="tabular-nums" style={{ color: 'var(--accent-primary)' }}>{activeCount}</strong> dari{' '}
              <strong className="tabular-nums">{sortedPhotos.length}</strong> foto aktif tampil di halaman depan.
            </p>
          </div>
          <SaveButton
            type="button"
            onClick={handleSaveDisplayConfig}
            state={configSaveState}
            label="Simpan Pengaturan"
            savingLabel="Menyimpan..."
            savedLabel="Tersimpan!"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 pt-1">
          <div className="md:col-span-7">
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Urutan Pemutaran Foto
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModeDraft('sequential')}
                className="flex items-center gap-2.5 rounded-xl border-2 px-3.5 py-2.5 text-left text-xs font-semibold cursor-pointer transition"
                style={{
                  borderColor: modeDraft === 'sequential' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: modeDraft === 'sequential' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: modeDraft === 'sequential' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <ListOrdered className="h-4 w-4 shrink-0" />
                <div>
                  <div className="font-bold">Berurutan</div>
                  <div className="text-[11px] opacity-80 font-normal">Sesuai nomor urut #1, #2, dst.</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setModeDraft('random')}
                className="flex items-center gap-2.5 rounded-xl border-2 px-3.5 py-2.5 text-left text-xs font-semibold cursor-pointer transition"
                style={{
                  borderColor: modeDraft === 'random' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: modeDraft === 'random' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: modeDraft === 'random' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <Shuffle className="h-4 w-4 shrink-0" />
                <div>
                  <div className="font-bold">Acak Otomatis</div>
                  <div className="text-[11px] opacity-80 font-normal">Foto aktif diacak bergantian</div>
                </div>
              </button>
            </div>
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Durasi Ganti Foto Otomatis
            </label>
            <select
              value={intervalDraft}
              onChange={(e) => setIntervalDraft(Number(e.target.value))}
              className="input-field w-full px-3 py-2.5 text-xs font-semibold tabular-nums"
            >
              <option value={3}>Setiap 3 detik</option>
              <option value={5}>Setiap 5 detik (Disarankan)</option>
              <option value={7}>Setiap 7 detik</option>
              <option value={10}>Setiap 10 detik</option>
              <option value={15}>Setiap 15 detik</option>
            </select>
          </div>
        </div>
      </div>

      {/* Form Konfirmasi Foto Hasil Potong */}
      {croppedDataUrl && (
        <form
          onSubmit={handleConfirmUpload}
          className="surface-card p-5 border-2 space-y-4"
          style={{ borderColor: 'var(--accent-primary)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Pratinjau Foto Siap Diunggah (16:10)
            </h3>
            <button
              type="button"
              disabled={uploading}
              onClick={() => {
                setCroppedDataUrl('');
                setUploadCaption('');
              }}
              className="text-xs font-semibold underline cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              Batalkan
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-6">
              <div
                className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <img
                  src={croppedDataUrl}
                  alt="Pratinjau Foto Landing Page"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
            <div className="md:col-span-6 space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Keterangan / Judul Foto (Opsional)
                </label>
                <input
                  type="text"
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder="Contoh: Pembinaan Halaqah Tarbiyah di Wilayah Penugasan"
                  className="input-field w-full px-3 py-2.5"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={uploadActive}
                  onChange={(e) => setUploadActive(e.target.checked)}
                />
                <span className="font-semibold">Langsung aktifkan untuk tampil di Landing Page</span>
              </label>

              <div className="pt-2 flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={uploading}
                  className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {uploading ? (
                    <SmartLoader size="xs" inline label="Mengunggah foto..." context="landing-photo-upload" />
                  ) : (
                    <>
                      <Upload className="h-4 w-4 shrink-0" />
                      <span>Simpan &amp; Unggah Foto</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  Pilih Foto Lain
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Daftar Galeri Foto */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Daftar Foto Tersimpan ({sortedPhotos.length})
          </h2>
          {sortedPhotos.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => handleBulkActive(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <CheckSquare className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>Aktifkan Semua</span>
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => handleBulkActive(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                <Square className="h-3.5 w-3.5" />
                <span>Nonaktifkan Semua</span>
              </button>
            </div>
          )}
        </div>

        {isLoading && sortedPhotos.length === 0 ? (
          <div className="surface-card p-10 flex items-center justify-center">
            <SmartLoader size="sm" inline label="Memuat daftar foto Landing Page..." context="landing-photos" />
          </div>
        ) : sortedPhotos.length === 0 ? (
          <div className="surface-card p-10 text-center space-y-3">
            <div
              className="mx-auto h-12 w-12 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <Images className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Belum ada foto Landing Page yang diunggah
              </p>
              <p className="mt-1 text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                Unggah foto kegiatan dakwah, halaqah, atau penugasan dai. Anda dapat mengunggah puluhan foto dan memilih foto mana saja yang aktif ditampilkan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" />
              <span>Unggah Foto Pertama</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sortedPhotos.map((photo, idx) => {
              const displayUrl = getDirectDriveLink(photo.url) || photo.url;
              return (
                <div
                  key={photo.id}
                  className="surface-card overflow-hidden flex flex-col justify-between transition"
                  style={{
                    opacity: photo.active ? 1 : 0.72,
                  }}
                >
                  <div>
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                      <img
                        src={displayUrl}
                        alt={photo.caption || `Foto Landing Page ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        <span className="rounded-lg bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                          #{idx + 1}
                        </span>
                        <span
                          className="rounded-lg px-2 py-0.5 text-[10px] font-bold border"
                          style={{
                            backgroundColor: photo.active
                              ? 'var(--status-success-bg)'
                              : 'rgba(15, 23, 42, 0.75)',
                            borderColor: photo.active
                              ? 'var(--status-success-border)'
                              : 'rgba(255,255,255,0.2)',
                            color: photo.active ? 'var(--status-success-text)' : '#e2e8f0',
                          }}
                        >
                          {photo.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(photo)}
                        className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                        title="Lihat ukuran penuh"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="p-3.5 space-y-2">
                      <p
                        className="text-xs font-semibold line-clamp-2 min-h-[2rem]"
                        style={{ color: photo.caption ? 'var(--text-primary)' : 'var(--text-muted)' }}
                      >
                        {photo.caption || 'Tanpa keterangan foto'}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {photo.uploadedBy ? `Oleh ${photo.uploadedBy}` : 'Pengelola'}
                        {photo.uploadedAt ? ` · ${formatDateId(photo.uploadedAt)}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Kontrol Aktif, Urutan, Edit, Hapus */}
                  <div
                    className="px-3.5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleToggleActive(photo)}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      style={{
                        borderColor: photo.active
                          ? 'var(--status-success-border)'
                          : 'var(--border-subtle)',
                        backgroundColor: photo.active
                          ? 'var(--status-success-bg)'
                          : 'var(--bg-surface)',
                        color: photo.active
                          ? 'var(--status-success-text)'
                          : 'var(--text-secondary)',
                      }}
                    >
                      {photo.active ? (
                        <Check className="h-3 w-3 shrink-0" />
                      ) : (
                        <Square className="h-3 w-3 shrink-0" />
                      )}
                      <span>{photo.active ? 'Tampil' : 'Nonaktif'}</span>
                    </button>

                    <div className="flex items-center gap-1">
                      {sortedPhotos.length > 1 && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0 || busyAction}
                            onClick={() => handleMovePhoto(photo.id, -1)}
                            className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-secondary)',
                            }}
                            title="Geser ke urutan sebelumnya"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sortedPhotos.length - 1 || busyAction}
                            onClick={() => handleMovePhoto(photo.id, 1)}
                            className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-secondary)',
                            }}
                            title="Geser ke urutan berikutnya"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingPhoto({ ...photo })}
                        className="p-1.5 rounded-lg border cursor-pointer"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-secondary)',
                        }}
                        title="Ubah keterangan foto"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingPhoto(photo)}
                        className="p-1.5 rounded-lg border cursor-pointer text-red-600"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface)',
                        }}
                        title="Hapus foto"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Cropper Foto Landing Page (16:10) */}
      <ImageCropperModal
        open={cropperOpen}
        imageSrc={rawImageSrc}
        mode="landing"
        onClose={() => {
          setCropperOpen(false);
          setRawImageSrc('');
        }}
        onCropComplete={handleCropDone}
      />

      {/* Modal Edit Keterangan */}
      <AppModal
        open={Boolean(editingPhoto)}
        onClose={() => setEditingPhoto(null)}
        maxWidthClass="max-w-md"
        title="Ubah Keterangan Foto"
        onSubmit={handleSaveCaption}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingPhoto(null)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={captionSaveState}
              label="Simpan"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        {editingPhoto && (
          <div className="space-y-3 text-xs">
            <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <img
                src={getDirectDriveLink(editingPhoto.url) || editingPhoto.url}
                alt="Pratinjau"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Keterangan Foto (tampil di bawah foto pada Landing Page)
              </label>
              <input
                type="text"
                value={editingPhoto.caption}
                onChange={(e) => setEditingPhoto({ ...editingPhoto, caption: e.target.value })}
                placeholder="Kosongkan jika tidak ingin menampilkan keterangan"
                className="input-field w-full px-3 py-2"
              />
            </div>
          </div>
        )}
      </AppModal>

      {/* Modal Pratinjau Penuh */}
      <AppModal
        open={Boolean(previewPhoto)}
        onClose={() => setPreviewPhoto(null)}
        maxWidthClass="max-w-3xl"
        title={previewPhoto?.caption || 'Pratinjau Foto Landing Page'}
      >
        {previewPhoto && (
          <div className="space-y-2">
            <img
              src={getDirectDriveLink(previewPhoto.url) || previewPhoto.url}
              alt={previewPhoto.caption || 'Foto Landing Page'}
              referrerPolicy="no-referrer"
              className="w-full rounded-xl object-contain max-h-[70vh]"
            />
          </div>
        )}
      </AppModal>

      {/* Modal Konfirmasi Hapus */}
      <AppModal
        open={Boolean(deletingPhoto)}
        onClose={() => setDeletingPhoto(null)}
        maxWidthClass="max-w-sm"
        title="Hapus Foto Landing Page"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeletingPhoto(null)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={busyAction}
              className="rounded-xl px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 cursor-pointer disabled:opacity-50"
            >
              Ya, Hapus
            </button>
          </div>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Foto ini akan dihapus dari daftar Landing Page. Lanjutkan menghapus?
        </p>
      </AppModal>
    </div>
  );
};
