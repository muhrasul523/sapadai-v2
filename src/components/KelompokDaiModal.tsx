import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  CheckSquare,
  Filter,
  Info,
  Search,
  Square,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { AdminAccount, KelompokDai, UserAccount } from '../types/sapadai';
import { AppModal } from './AppModal';
import { SaveButton, type SaveVisualState } from './SaveButton';
import { SyariAvatar } from './BrandMark';
import { formatNumberId, normalizeWhatsApp } from '../utils/formatters';
import { getCanonicalDaiName } from '../utils/kinerjaHelpers';
import { buildDaiKelompokMap } from '../utils/kelompokHelpers';
import { sortProvinsiByCode } from '../services/wilayahService';

type DaiPickerSortKey = 'id_asc' | 'id_desc' | 'nama_asc' | 'nama_desc' | 'prov_asc';

interface KelompokDaiModalProps {
  open: boolean;
  onClose: () => void;
  editingKelompok: KelompokDai | null;
  preselectedAdmin: AdminAccount | null;
  admins: AdminAccount[];
  allUsers: UserAccount[];
  kelompokList: KelompokDai[];
  onSave: (
    payload: Partial<KelompokDai> & {
      namaKelompok: string;
      pjNama: string;
      memberIds: string[];
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const KelompokDaiModal: React.FC<KelompokDaiModalProps> = ({
  open,
  onClose,
  editingKelompok,
  preselectedAdmin,
  admins,
  allUsers,
  kelompokList,
  onSave,
}) => {
  const [namaKelompok, setNamaKelompok] = useState('');
  const [pjAdminId, setPjAdminId] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Picker filters & sorting
  const [searchDai, setSearchDai] = useState('');
  const [sortBy, setSortBy] = useState<DaiPickerSortKey>('nama_asc');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [provFilter, setProvFilter] = useState<string>('ALL');
  const [alumniFilter, setAlumniFilter] = useState<string>('ALL');
  const [tahunFilter, setTahunFilter] = useState<string>('ALL');
  const [membershipFilter, setMembershipFilter] = useState<
    'ALL' | 'SELECTED' | 'UNASSIGNED' | 'ASSIGNED_ANY'
  >('ALL');
  const [showFilters, setShowFilters] = useState(false);

  const [saveState, setSaveState] = useState<SaveVisualState>('idle');
  const [formError, setFormError] = useState('');

  // Hitung berapa kelompok yang sudah dipimpin tiap Admin (1 Admin boleh jadi PJ di 2+ kelompok)
  const adminGroupCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const k of kelompokList) {
      if (editingKelompok && k.id === editingKelompok.id) continue;
      const aid = String(k.pjAdminId || '').trim().toUpperCase();
      if (aid) counts.set(aid, (counts.get(aid) || 0) + 1);
    }
    return counts;
  }, [kelompokList, editingKelompok]);

  const selectedAdmin = useMemo(() => {
    const target = pjAdminId.trim().toUpperCase();
    if (!target) return null;
    return admins.find((a) => a.id.trim().toUpperCase() === target) || null;
  }, [admins, pjAdminId]);

  // Reset form state whenever modal opens
  useEffect(() => {
    if (!open) return;
    setFormError('');
    setSaveState('idle');
    setSearchDai('');
    setProvFilter('ALL');
    setAlumniFilter('ALL');
    setTahunFilter('ALL');
    setMembershipFilter('ALL');
    setShowFilters(false);

    if (editingKelompok) {
      setNamaKelompok(editingKelompok.namaKelompok || '');
      const matchedAdmin =
        admins.find(
          (a) =>
            a.id.trim().toUpperCase() ===
            String(editingKelompok.pjAdminId || '').trim().toUpperCase()
        ) ||
        admins.find(
          (a) =>
            normalizeWhatsApp(a.whatsapp) &&
            normalizeWhatsApp(a.whatsapp) === normalizeWhatsApp(editingKelompok.pjWa || '')
        ) ||
        null;
      setPjAdminId(matchedAdmin?.id || editingKelompok.pjAdminId || '');
      setSelectedIds(
        Array.from(
          new Set((editingKelompok.memberIds || []).map((id) => String(id).trim().toUpperCase()))
        )
      );
      setGenderFilter(matchedAdmin ? matchedAdmin.gender : 'ALL');
    } else if (preselectedAdmin) {
      const existingCount = kelompokList.filter(
        (k) => k.pjAdminId.trim().toUpperCase() === preselectedAdmin.id.trim().toUpperCase()
      ).length;
      setNamaKelompok(
        existingCount > 0
          ? `Kelompok ${preselectedAdmin.nama} ${existingCount + 1}`
          : `Kelompok ${preselectedAdmin.nama}`
      );
      setPjAdminId(preselectedAdmin.id);
      setSelectedIds([]);
      setGenderFilter(preselectedAdmin.gender);
    } else {
      setNamaKelompok('');
      setPjAdminId('');
      setSelectedIds([]);
      setGenderFilter('ALL');
    }
  }, [open, editingKelompok, preselectedAdmin, admins, kelompokList]);

  const handleSelectAdmin = (adminId: string) => {
    setPjAdminId(adminId);
    const adm = admins.find((a) => a.id === adminId);
    if (adm && !editingKelompok) {
      setGenderFilter(adm.gender);
    }
  };

  // Master Dai/Daiyah list
  const daiUsers = useMemo(() => {
    return allUsers.filter(
      (u) =>
        u.role === 'dai' ||
        u.role === 'daiyah' ||
        u.roles?.includes('dai') ||
        u.roles?.includes('daiyah')
    );
  }, [allUsers]);

  // Map every Dai ID -> list of ALL KelompokDai
  const daiKelompokMap = useMemo(() => buildDaiKelompokMap(kelompokList), [kelompokList]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  // Dynamic filter dropdown options (urut kode wilayah)
  const provOptions = useMemo(() => {
    const set = new Set<string>();
    daiUsers.forEach((u) => {
      const p = String(u.provinsiPenempatan || '').trim();
      if (p) set.add(p);
    });
    return sortProvinsiByCode(Array.from(set));
  }, [daiUsers]);

  const alumniOptions = useMemo(() => {
    const set = new Set<string>();
    daiUsers.forEach((u) => {
      const al = String(u.profil?.alumni || u.profil?.almamater || u.asalAlumni || '').trim();
      if (al) set.add(al);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [daiUsers]);

  const tahunOptions = useMemo(() => {
    const set = new Set<string>();
    daiUsers.forEach((u) => {
      const th = String(
        u.profil?.tahunDiutus || u.profil?.tahunTugasMulai || u.tahunAngkatan || ''
      ).trim();
      if (th) set.add(th);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a, 'id'));
  }, [daiUsers]);

  const filteredDai = useMemo(() => {
    const q = searchDai.trim().toLowerCase();
    const matched = daiUsers.filter((u) => {
      const uid = u.id.trim().toUpperCase();
      if (genderFilter !== 'ALL' && u.gender !== genderFilter) return false;
      if (provFilter !== 'ALL' && String(u.provinsiPenempatan || '').trim() !== provFilter) {
        return false;
      }
      if (alumniFilter !== 'ALL') {
        const al = String(u.profil?.alumni || u.profil?.almamater || u.asalAlumni || '').trim();
        if (al !== alumniFilter) return false;
      }
      if (tahunFilter !== 'ALL') {
        const th = String(
          u.profil?.tahunDiutus || u.profil?.tahunTugasMulai || u.tahunAngkatan || ''
        ).trim();
        if (th !== tahunFilter) return false;
      }
      const existingGroups = (daiKelompokMap.get(uid) || []).filter(
        (k) => !editingKelompok || k.id !== editingKelompok.id
      );
      if (membershipFilter === 'SELECTED' && !selectedSet.has(uid)) return false;
      if (membershipFilter === 'UNASSIGNED' && existingGroups.length > 0) return false;
      if (membershipFilter === 'ASSIGNED_ANY' && existingGroups.length === 0) return false;

      if (q) {
        const hay = [
          getCanonicalDaiName(u),
          u.namaLengkap,
          u.id,
          u.whatsapp,
          u.provinsiPenempatan,
          u.kabupatenPenempatan,
          u.unitPenempatan,
          u.profil?.alumni,
          u.profil?.tahunDiutus,
          ...existingGroups.map((g) => `${g.namaKelompok} ${g.pjNama}`),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...matched].sort((a, b) => {
      switch (sortBy) {
        case 'id_asc':
          return a.id.localeCompare(b.id, 'id', { numeric: true });
        case 'id_desc':
          return b.id.localeCompare(a.id, 'id', { numeric: true });
        case 'nama_desc':
          return getCanonicalDaiName(b).localeCompare(getCanonicalDaiName(a), 'id');
        case 'prov_asc': {
          const pa = String(a.provinsiPenempatan || '');
          const pb = String(b.provinsiPenempatan || '');
          const cmp = pa.localeCompare(pb, 'id');
          return cmp !== 0 ? cmp : getCanonicalDaiName(a).localeCompare(getCanonicalDaiName(b), 'id');
        }
        case 'nama_asc':
        default:
          return getCanonicalDaiName(a).localeCompare(getCanonicalDaiName(b), 'id');
      }
    });
  }, [
    daiUsers,
    genderFilter,
    provFilter,
    alumniFilter,
    tahunFilter,
    membershipFilter,
    searchDai,
    sortBy,
    daiKelompokMap,
    editingKelompok,
    selectedSet,
  ]);

  const activePickerFilterCount =
    (genderFilter !== 'ALL' ? 1 : 0) +
    (provFilter !== 'ALL' ? 1 : 0) +
    (alumniFilter !== 'ALL' ? 1 : 0) +
    (tahunFilter !== 'ALL' ? 1 : 0) +
    (membershipFilter !== 'ALL' ? 1 : 0);

  const toggleMember = (daiId: string) => {
    const clean = daiId.trim().toUpperCase();
    setSelectedIds((prev) =>
      prev.includes(clean) ? prev.filter((x) => x !== clean) : [...prev, clean]
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredDai.forEach((u) => next.add(u.id.trim().toUpperCase()));
      return Array.from(next);
    });
  };

  const unselectFiltered = () => {
    const filteredSet = new Set(filteredDai.map((u) => u.id.trim().toUpperCase()));
    setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!namaKelompok.trim()) {
      setFormError('Nama Kelompok Dai wajib diisi.');
      return;
    }
    const resolvedAdmin = selectedAdmin;
    const finalPjNama = resolvedAdmin?.nama || editingKelompok?.pjNama || '';
    const finalPjWa = normalizeWhatsApp(resolvedAdmin?.whatsapp || editingKelompok?.pjWa || '');
    const finalPjEmail = (resolvedAdmin?.email || editingKelompok?.pjEmail || '').trim().toLowerCase();

    if (!pjAdminId.trim() || !finalPjNama) {
      setFormError('Silakan pilih PJ Dai dari daftar akun Admin.');
      return;
    }

    setSaveState('saving');
    const res = await onSave({
      id: editingKelompok?.id || undefined,
      namaKelompok: namaKelompok.trim(),
      pjAdminId: pjAdminId.trim().toUpperCase(),
      pjNama: finalPjNama,
      pjWa: finalPjWa,
      pjEmail: finalPjEmail,
      memberIds: selectedIds,
      catatan: '',
    });
    if (res.ok) {
      setSaveState('saved');
      window.setTimeout(() => {
        setSaveState('idle');
        onClose();
      }, 400);
    } else {
      setSaveState('idle');
      setFormError(res.error || 'Gagal menyimpan Kelompok Dai.');
    }
  };

  return (
    <AppModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      title={
        editingKelompok
          ? `Kelola Kelompok Dai · ${editingKelompok.namaKelompok}`
          : preselectedAdmin
          ? `Tetapkan PJ Dai · ${preselectedAdmin.nama}`
          : 'Tambah Kelompok Dai (PJ Dai)'
      }
      subtitle="1 Admin dapat menjadi PJ di 2 kelompok atau lebih, dan 1 Dai dapat masuk ke beberapa Kelompok PJ sekaligus."
      onSubmit={handleSubmit}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Anggota terpilih:{' '}
            <span className="font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
              {formatNumberId(selectedIds.length)} Dai/Daiyah
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-secondary text-xs">
              Batal
            </button>
            <SaveButton
              type="submit"
              state={saveState}
              label={editingKelompok ? 'Simpan Perubahan Kelompok' : 'Simpan Kelompok Dai'}
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {formError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {formError}
          </div>
        )}

        {/* Bagian 1: Nama Kelompok & Pilih Akun Admin PJ Dai */}
        <div
          className="rounded-xl border p-3.5 space-y-3"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface-muted)',
          }}
        >
          <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            <UserCheck className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <span>Identitas Kelompok &amp; Penanggung Jawab (PJ Dai)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Kelompok Dai <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={namaKelompok}
                onChange={(e) => setNamaKelompok(e.target.value)}
                placeholder="Contoh: Dai 2026 / Kelompok Sulawesi 1"
                className="input-field text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                Pilih PJ Dai (dari Akun Admin) <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={pjAdminId}
                onChange={(e) => handleSelectAdmin(e.target.value)}
                className="input-field text-xs"
              >
                <option value="">-- Pilih Akun Admin sebagai PJ Dai --</option>
                {admins.map((adm) => {
                  const ledCount = adminGroupCountMap.get(adm.id.trim().toUpperCase()) || 0;
                  return (
                    <option key={adm.id} value={adm.id}>
                      {adm.nama} ({adm.gender === 'P' ? 'Admin Muslimah' : 'Admin'} · {adm.whatsapp}
                      {ledCount > 0 ? ` · PJ di ${ledCount} klp` : ''})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        {/* Bagian 2: Pemilih Daftar Dai/Daiyah */}
        <div
          className="rounded-xl border overflow-hidden"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          {/* Toolbar Search + Sort + Filter + Bulk Actions */}
          <div
            className="p-3 border-b space-y-2.5"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <span>Pilih Anggota Dai / Daiyah</span>
                <span
                  className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  {formatNumberId(selectedIds.length)} terpilih
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-1">
                  <ArrowUpDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  <select
                    aria-label="Urutkan daftar Dai"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as DaiPickerSortKey)}
                    className="input-field text-[11px] py-1 px-2"
                    style={{ minHeight: '30px' }}
                  >
                    <option value="nama_asc">Urut: Nama (A-Z)</option>
                    <option value="nama_desc">Urut: Nama (Z-A)</option>
                    <option value="id_asc">Urut: ID Dai (A-Z)</option>
                    <option value="id_desc">Urut: ID Dai (Z-A)</option>
                    <option value="prov_asc">Urut: Provinsi (A-Z)</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className="btn-secondary text-[11px] px-2.5 py-1.5"
                  style={
                    activePickerFilterCount > 0 || showFilters
                      ? {
                          borderColor: 'var(--accent-primary)',
                          color: 'var(--accent-primary)',
                          backgroundColor: 'var(--accent-soft)',
                        }
                      : undefined
                  }
                >
                  <Filter className="h-3.5 w-3.5" />
                  <span>Filter</span>
                  {activePickerFilterCount > 0 && (
                    <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                      {activePickerFilterCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="btn-secondary text-[11px] px-2.5 py-1.5"
                  title="Centang semua Dai yang cocok dengan pencarian/filter saat ini"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>Pilih Hasil ({formatNumberId(filteredDai.length)})</span>
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={unselectFiltered}
                    className="btn-secondary text-[11px] px-2.5 py-1.5"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>Lepas Hasil</span>
                  </button>
                )}
              </div>
            </div>

            <div className="relative">
              <Search
                className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={searchDai}
                onChange={(e) => setSearchDai(e.target.value)}
                placeholder="Cari nama Dai/Daiyah, ID Dai, provinsi, kabupaten, atau nama kelompok lain..."
                className="input-field pl-9 pr-8 text-xs"
              />
              {searchDai && (
                <button
                  type="button"
                  onClick={() => setSearchDai('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-1">
                <select
                  value={genderFilter}
                  onChange={(e) => setGenderFilter(e.target.value as 'ALL' | 'L' | 'P')}
                  className="input-field text-[11px] py-1.5"
                >
                  <option value="ALL">Semua Jenis (Dai &amp; Daiyah)</option>
                  <option value="L">Dai (Laki-laki)</option>
                  <option value="P">Daiyah (Perempuan)</option>
                </select>
                <select
                  value={provFilter}
                  onChange={(e) => setProvFilter(e.target.value)}
                  className="input-field text-[11px] py-1.5"
                >
                  <option value="ALL">Semua Provinsi</option>
                  {provOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={alumniFilter}
                  onChange={(e) => setAlumniFilter(e.target.value)}
                  className="input-field text-[11px] py-1.5"
                >
                  <option value="ALL">Semua Alumni / Jenis Dai</option>
                  {alumniOptions.map((al) => (
                    <option key={al} value={al}>
                      {al}
                    </option>
                  ))}
                </select>
                <select
                  value={tahunFilter}
                  onChange={(e) => setTahunFilter(e.target.value)}
                  className="input-field text-[11px] py-1.5"
                >
                  <option value="ALL">Semua Tahun Diutus</option>
                  {tahunOptions.map((th) => (
                    <option key={th} value={th}>
                      Tahun {th}
                    </option>
                  ))}
                </select>
                <select
                  value={membershipFilter}
                  onChange={(e) =>
                    setMembershipFilter(
                      e.target.value as 'ALL' | 'SELECTED' | 'UNASSIGNED' | 'ASSIGNED_ANY'
                    )
                  }
                  className="input-field text-[11px] py-1.5"
                >
                  <option value="ALL">Semua Status Kelompok</option>
                  <option value="SELECTED">Yang Dipilih ({selectedIds.length})</option>
                  <option value="UNASSIGNED">Belum Punya Kelompok</option>
                  <option value="ASSIGNED_ANY">Sudah Punya Kelompok Lain</option>
                </select>
              </div>
            )}

            <div
              className="flex items-center gap-1.5 text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>
                Satu Dai boleh tergabung di beberapa PJ/Kelompok sekaligus. Label berwarna di sebelah nama menunjukkan kelompok yang sudah ditempati Dai tersebut.
              </span>
            </div>
          </div>

          {/* Scrollable List of Dai */}
          <div className="max-h-[340px] overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {filteredDai.length === 0 ? (
              <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Tidak ada Dai/Daiyah yang sesuai dengan filter pencarian.
              </div>
            ) : (
              filteredDai.map((u) => {
                const uid = u.id.trim().toUpperCase();
                const isSelected = selectedSet.has(uid);
                const otherGroups = (daiKelompokMap.get(uid) || []).filter(
                  (k) => !editingKelompok || k.id !== editingKelompok.id
                );
                const alumni = u.profil?.alumni || u.profil?.almamater || u.asalAlumni || '';
                const tahun =
                  u.profil?.tahunDiutus || u.profil?.tahunTugasMulai || u.tahunAngkatan || '';

                return (
                  <label
                    key={u.id}
                    className="flex items-start sm:items-center gap-3 px-3.5 py-2.5 cursor-pointer transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleMember(uid)}
                      className="sr-only"
                    />
                    <span
                      className="mt-0.5 sm:mt-0 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors"
                      style={{
                        borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-strong)',
                        backgroundColor: isSelected ? 'var(--accent-primary)' : 'var(--bg-surface)',
                        color: '#ffffff',
                      }}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>

                    <SyariAvatar
                      gender={u.gender}
                      name={getCanonicalDaiName(u)}
                      photoUrl={u.profil?.fotoWajahUrl}
                      size="sm"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="font-bold text-xs truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {getCanonicalDaiName(u)}
                        </span>
                        <span
                          className="font-mono-code text-[10px] px-1.5 py-0.5 rounded border"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                            backgroundColor: 'var(--bg-surface)',
                          }}
                        >
                          {u.id}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            u.gender === 'P'
                              ? 'bg-pink-500/12 text-pink-700 dark:text-pink-300'
                              : 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {u.gender === 'P' ? 'Daiyah' : 'Dai'}
                        </span>
                      </div>

                      <div
                        className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {u.provinsiPenempatan && (
                          <span>
                            {u.provinsiPenempatan}
                            {u.kabupatenPenempatan ? ` · ${u.kabupatenPenempatan}` : ''}
                          </span>
                        )}
                        {alumni && <span>Alumni: {alumni}</span>}
                        {tahun && <span>Diutus: {tahun}</span>}
                      </div>

                      {/* Info Kelompok lain yang sudah ditempati Dai ini */}
                      {otherGroups.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          <span
                            className="text-[10px] font-semibold"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Sudah di kelompok:
                          </span>
                          {otherGroups.map((grp) => (
                            <span
                              key={grp.id}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                              title={`PJ: ${grp.pjNama} (${grp.pjWa || '-'})`}
                            >
                              {grp.namaKelompok}
                              <span className="opacity-75">· PJ {grp.pjNama}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </div>
    </AppModal>
  );
};
