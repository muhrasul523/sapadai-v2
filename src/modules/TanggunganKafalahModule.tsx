import React, { useMemo, useState } from 'react';
import { Download, Edit3, HeartHandshake, Plus, Search, Trash2, Users } from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SyariAvatar } from '../components/BrandMark';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import type {
  AuthRole,
  GenderCode,
  TanggunganItem,
  UserAccount,
} from '../types/sapadai';
import { exportToCSV, formatDateId } from '../utils/formatters';

interface TanggunganKafalahModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  allUsers: UserAccount[];
  scopedUsers: UserAccount[];
  isLoading?: boolean;
  onUpdateUser: (updated: UserAccount) => Promise<void>;
  onToast: (msg: string) => void;
}

type TanggunganSortKey =
  | 'daiNama'
  | 'nama'
  | 'hubungan'
  | 'gender'
  | 'tanggalLahir'
  | 'statusTanggungan';

const HUBUNGAN_OPTIONS: TanggunganItem['hubungan'][] = [
  'Istri',
  'Suami',
  'Anak',
  'Orang Tua',
  'Lainnya',
];

export const TanggunganKafalahModule: React.FC<TanggunganKafalahModuleProps> = ({
  role,
  currentUser,
  allUsers,
  scopedUsers,
  isLoading = false,
  onUpdateUser,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';
  const isDaiSelf = role === 'dai' || role === 'daiyah';
  const canEditOwn = isDaiSelf;
  const canEditAny = isSuperAdmin;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Aktif Ditanggung' | 'Tidak Ditanggung'>('ALL');
  const [hubunganFilter, setHubunganFilter] = useState<'ALL' | TanggunganItem['hubungan']>('ALL');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [selectedDaiId, setSelectedDaiId] = useState<string>(currentUser.id);
  const [modalOpen, setModalOpen] = useState(false);
  const [targetUserId, setTargetUserId] = useState<string>(currentUser.id);
  const [editingItem, setEditingItem] = useState<TanggunganItem | null>(null);
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');

  const directoryUsers = useMemo(() => {
    const base = isSuperAdmin ? allUsers : scopedUsers;
    if (isDaiSelf) return [currentUser];
    return base.filter((u) => {
      if (genderFilter !== 'ALL' && u.gender !== genderFilter) return false;
      return true;
    });
  }, [isSuperAdmin, isDaiSelf, allUsers, scopedUsers, currentUser, genderFilter]);

  const flatRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: { user: UserAccount; item: TanggunganItem }[] = [];
    for (const u of directoryUsers) {
      for (const item of u.tanggungan || []) {
        if (statusFilter !== 'ALL' && item.statusTanggungan !== statusFilter) continue;
        if (hubunganFilter !== 'ALL' && item.hubungan !== hubunganFilter) continue;
        if (
          q &&
          !u.namaLengkap.toLowerCase().includes(q) &&
          !u.id.toLowerCase().includes(q) &&
          !item.nama.toLowerCase().includes(q) &&
          !item.hubungan.toLowerCase().includes(q) &&
          !(item.keterangan || '').toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({ user: u, item });
      }
    }
    return list;
  }, [directoryUsers, search, statusFilter, hubunganFilter]);

  const tanggunganTable = useDataTable<{ user: UserAccount; item: TanggunganItem }, TanggunganSortKey>({
    items: flatRows,
    initialSortKey: isDaiSelf ? 'nama' : 'daiNama',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: ({ user, item }, key) => {
      switch (key) {
        case 'daiNama':
          return user.namaLengkap;
        case 'nama':
          return item.nama;
        case 'hubungan':
          return item.hubungan;
        case 'gender':
          return item.gender;
        case 'tanggalLahir':
          return item.tanggalLahir || '';
        case 'statusTanggungan':
          return item.statusTanggungan;
      }
    },
  });

  const summary = useMemo(() => {
    const totalTanggungan = flatRows.length;
    const aktif = flatRows.filter((r) => r.item.statusTanggungan === 'Aktif Ditanggung').length;
    const daiMemilikiTanggungan = new Set(flatRows.map((r) => r.user.id)).size;
    return { totalTanggungan, aktif, daiMemilikiTanggungan };
  }, [flatRows]);

  const openAddModal = (ownerId?: string) => {
    const uid = ownerId || (isDaiSelf ? currentUser.id : selectedDaiId || directoryUsers[0]?.id || currentUser.id);
    setTargetUserId(uid);
    setEditingItem({
      id: `TGG-${Date.now().toString().slice(-5)}`,
      nama: '',
      hubungan: currentUser.gender === 'P' && isDaiSelf ? 'Anak' : 'Istri',
      gender: 'P',
      tanggalLahir: '',
      statusTanggungan: 'Aktif Ditanggung',
      keterangan: '',
    });
    setSaveState('idle');
    setModalOpen(true);
  };

  const openEditModal = (ownerId: string, item: TanggunganItem) => {
    setTargetUserId(ownerId);
    setEditingItem({ ...item });
    setSaveState('idle');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.nama.trim()) return;
    const owner = (isSuperAdmin ? allUsers : scopedUsers).find((u) => u.id === targetUserId) || currentUser;

    setSaveState('saving');
    try {
      const prevList = Array.isArray(owner.tanggungan) ? [...owner.tanggungan] : [];
      const idx = prevList.findIndex((t) => t.id === editingItem.id);
      const cleanItem: TanggunganItem = {
        ...editingItem,
        nama: editingItem.nama.trim(),
        keterangan: (editingItem.keterangan || '').trim(),
      };
      if (idx >= 0) prevList[idx] = cleanItem;
      else prevList.push(cleanItem);

      const activeCount = prevList.filter((t) => t.statusTanggungan === 'Aktif Ditanggung').length;

      await onUpdateUser({
        ...owner,
        tanggungan: prevList,
        profil: {
          ...owner.profil,
          jumlahTanggungan: activeCount,
        },
      });
      setSaveState('saved');
      window.setTimeout(() => {
        setSaveState('idle');
        setModalOpen(false);
      }, 450);
      onToast(`Data tanggungan "${cleanItem.nama}" berhasil disimpan.`);
    } catch {
      setSaveState('idle');
    }
  };

  const handleDelete = async (owner: UserAccount, itemId: string, itemName: string) => {
    const prevList = Array.isArray(owner.tanggungan) ? owner.tanggungan : [];
    const nextList = prevList.filter((t) => t.id !== itemId);
    const activeCount = nextList.filter((t) => t.statusTanggungan === 'Aktif Ditanggung').length;
    await onUpdateUser({
      ...owner,
      tanggungan: nextList,
      profil: {
        ...owner.profil,
        jumlahTanggungan: activeCount,
      },
    });
    onToast(`Tanggungan "${itemName}" dihapus.`);
  };

  const handleExport = () => {
    exportToCSV(
      `tanggungan-kafalah-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ID Dai/Daiyah',
        'Nama Dai/Daiyah',
        'Nama Tanggungan',
        'Hubungan',
        'Jenis Kelamin',
        'Tanggal Lahir',
        'Status Tanggungan',
        'Keterangan',
      ],
      flatRows.map(({ user, item }) => [
        user.id,
        user.namaLengkap,
        item.nama,
        item.hubungan,
        item.gender === 'P' ? 'Perempuan' : 'Laki-laki',
        item.tanggalLahir,
        item.statusTanggungan,
        item.keterangan || '',
      ])
    );
    onToast('Rekap tanggungan kafalah berhasil diekspor (CSV).');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Tanggungan Kafalah Dai
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {isDaiSelf
              ? 'Kelola daftar anggota keluarga tanggungan kafalah Anda (istri/suami, anak, atau tanggungan lainnya).'
              : isSuperAdmin
                ? 'Pantau dan kelola daftar tanggungan keluarga penerima kafalah seluruh Dai & Daiyah.'
                : role === 'admin_muslimah'
                  ? 'Daftar tanggungan kafalah Daiyah (Perempuan) — mode lihat saja.'
                  : 'Daftar tanggungan kafalah Dai (Laki-laki) — mode lihat saja.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          {!isDaiSelf && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Ekspor CSV</span>
            </button>
          )}
          {(canEditOwn || canEditAny) && (
            <button
              type="button"
              onClick={() => openAddModal(isDaiSelf ? currentUser.id : undefined)}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Tanggungan</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Total Tanggungan Tercatat</span>
            <HeartHandshake className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {summary.totalTanggungan}
          </div>
        </div>
        <div className="surface-card p-5">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Aktif Ditanggung Kafalah</span>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--status-success)' }}>
            {summary.aktif}
          </div>
        </div>
        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {isDaiSelf ? 'Status Pernikahan' : 'SDM Memiliki Tanggungan'}
            </span>
            <Users className="h-4 w-4" style={{ color: 'var(--accent-secondary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {isDaiSelf ? currentUser.profil.statusPernikahan : summary.daiMemilikiTanggungan}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isDaiSelf
                  ? 'Cari nama tanggungan atau keterangan...'
                  : 'Cari nama Dai/Daiyah, ID, atau nama tanggungan...'
              }
              className="input-field w-full pl-10 pr-4 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin && (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {(
                  [
                    ['ALL', 'Semua'],
                    ['L', 'Dai (L)'],
                    ['P', 'Daiyah (P)'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setGenderFilter(val)}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: genderFilter === val ? 'var(--accent-primary)' : 'transparent',
                      color: genderFilter === val ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {(
                [
                  ['ALL', 'Semua Status'],
                  ['Aktif Ditanggung', 'Aktif'],
                  ['Tidak Ditanggung', 'Nonaktif'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStatusFilter(val)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: statusFilter === val ? 'var(--accent-primary)' : 'transparent',
                    color: statusFilter === val ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              value={hubunganFilter}
              onChange={(e) => setHubunganFilter(e.target.value as 'ALL' | TanggunganItem['hubungan'])}
              className="input-field px-3 py-1.5 text-xs"
              aria-label="Filter hubungan keluarga"
            >
              <option value="ALL">Semua Hubungan</option>
              {HUBUNGAN_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Tanggungan Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-3 px-3 w-11 text-center font-semibold">No.</th>
                {!isDaiSelf && (
                  <SortableHeader
                    label="Dai / Daiyah"
                    sortKey="daiNama"
                    activeKey={tanggunganTable.sortKey}
                    direction={tanggunganTable.sortDir}
                    onToggle={tanggunganTable.toggleSort}
                  />
                )}
                <SortableHeader
                  label="Nama Tanggungan"
                  sortKey="nama"
                  activeKey={tanggunganTable.sortKey}
                  direction={tanggunganTable.sortDir}
                  onToggle={tanggunganTable.toggleSort}
                />
                <SortableHeader
                  label="Hubungan"
                  sortKey="hubungan"
                  activeKey={tanggunganTable.sortKey}
                  direction={tanggunganTable.sortDir}
                  onToggle={tanggunganTable.toggleSort}
                />
                <SortableHeader
                  label="Jenis Kelamin"
                  sortKey="gender"
                  activeKey={tanggunganTable.sortKey}
                  direction={tanggunganTable.sortDir}
                  onToggle={tanggunganTable.toggleSort}
                />
                <SortableHeader
                  label="Tanggal Lahir"
                  sortKey="tanggalLahir"
                  activeKey={tanggunganTable.sortKey}
                  direction={tanggunganTable.sortDir}
                  onToggle={tanggunganTable.toggleSort}
                />
                <SortableHeader
                  label="Status Kafalah"
                  sortKey="statusTanggungan"
                  activeKey={tanggunganTable.sortKey}
                  direction={tanggunganTable.sortDir}
                  onToggle={tanggunganTable.toggleSort}
                />
                {(canEditOwn || canEditAny) && (
                  <th className="py-3 px-5 font-semibold text-right">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {isLoading && tanggunganTable.paginatedItems.length === 0 ? (
                <TableSkeletonRows
                  rows={6}
                  columns={isDaiSelf ? 7 : canEditAny ? 8 : 7}
                />
              ) : (
                <>
                  {tanggunganTable.paginatedItems.map(({ user, item }, idx) => {
                    const canModifyRow = canEditAny || (canEditOwn && user.id === currentUser.id);
                    return (
                      <tr key={`${user.id}-${item.id}`}>
                        <td className="py-3.5 px-3 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                          {tanggunganTable.startIndex + idx + 1}
                        </td>
                        {!isDaiSelf && (
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <SyariAvatar name={user.namaLengkap} gender={user.gender} size="sm" />
                              <div>
                                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {user.namaLengkap}
                                </div>
                                <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  {user.id}
                                </div>
                              </div>
                            </div>
                          </td>
                        )}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {item.nama}
                          </div>
                          {item.keterangan && (
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {item.keterangan}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                          {item.hubungan}
                        </td>
                        <td className="py-3.5 px-4" style={{ color: 'var(--text-secondary)' }}>
                          {item.gender === 'P' ? 'Perempuan' : 'Laki-laki'}
                        </td>
                        <td className="py-3.5 px-4 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {item.tanggalLahir ? formatDateId(item.tanggalLahir) : '-'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className="font-semibold text-xs"
                            style={{
                              color:
                                item.statusTanggungan === 'Aktif Ditanggung'
                                  ? 'var(--status-success)'
                                  : 'var(--text-muted)',
                            }}
                          >
                            {item.statusTanggungan}
                          </span>
                        </td>
                        {(canEditOwn || canEditAny) && (
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            {canModifyRow && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(user.id, item)}
                                  className="p-1.5 rounded-lg border cursor-pointer"
                                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                                  title="Edit"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(user, item.id, item.nama)}
                                  className="p-1.5 rounded-lg border cursor-pointer text-red-600 dark:text-red-400"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                  title="Hapus"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {tanggunganTable.totalItems === 0 && (
                    <tr>
                      <td
                        colSpan={isDaiSelf ? 6 : canEditAny ? 7 : 6}
                        className="py-10 text-center"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Belum ada data tanggungan kafalah yang cocok dengan filter ini.
                        {(canEditOwn || canEditAny) && ' Klik "Tambah Tanggungan" untuk menambahkan.'}
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={tanggunganTable.page}
          totalPages={tanggunganTable.totalPages}
          pageSize={tanggunganTable.pageSize}
          totalItems={tanggunganTable.totalItems}
          startIndex={tanggunganTable.startIndex}
          endIndex={tanggunganTable.endIndex}
          onPageChange={tanggunganTable.setPage}
          onPageSizeChange={tanggunganTable.setPageSize}
          itemLabel="tanggungan"
        />
      </div>

      {/* Add / Edit Tanggungan Modal */}
      <AppModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
        title="Data Tanggungan Kafalah"
        subtitle="Jumlah tanggungan aktif otomatis disinkronkan ke profil & perhitungan kafalah."
        onSubmit={handleSave}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={saveState}
              label="Simpan Tanggungan"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        {editingItem && (
          <div className="space-y-3.5 text-xs">
            {isSuperAdmin && (
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Pilih Dai / Daiyah
                </label>
                <select
                  value={targetUserId}
                  onChange={(e) => {
                    setTargetUserId(e.target.value);
                    setSelectedDaiId(e.target.value);
                  }}
                  className="input-field w-full px-3 py-2"
                >
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.id} — {u.namaLengkap}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Lengkap Anggota Keluarga <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={editingItem.nama}
                onChange={(e) => setEditingItem({ ...editingItem, nama: e.target.value })}
                placeholder="Nama lengkap tanggungan"
                className="input-field w-full px-3 py-2.5"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Hubungan Keluarga
                </label>
                <select
                  value={editingItem.hubungan}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      hubungan: e.target.value as TanggunganItem['hubungan'],
                    })
                  }
                  className="input-field w-full px-3 py-2"
                >
                  {HUBUNGAN_OPTIONS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Jenis Kelamin
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['L', 'P'] as GenderCode[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setEditingItem({ ...editingItem, gender: g })}
                      className="rounded-lg border py-2 text-xs font-semibold cursor-pointer"
                      style={{
                        borderColor:
                          editingItem.gender === g ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor:
                          editingItem.gender === g ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color:
                          editingItem.gender === g ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {g === 'L' ? 'Laki-laki' : 'Perempuan'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Tanggal Lahir
                </label>
                <input
                  type="date"
                  value={editingItem.tanggalLahir}
                  onChange={(e) => setEditingItem({ ...editingItem, tanggalLahir: e.target.value })}
                  className="input-field w-full px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Status Tanggungan
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['Aktif Ditanggung', 'Tidak Ditanggung'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditingItem({ ...editingItem, statusTanggungan: st })}
                      className="rounded-lg border py-2 px-1.5 text-[11px] font-semibold cursor-pointer"
                      style={{
                        borderColor:
                          editingItem.statusTanggungan === st
                            ? 'var(--accent-primary)'
                            : 'var(--border-subtle)',
                        backgroundColor:
                          editingItem.statusTanggungan === st
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface)',
                        color:
                          editingItem.statusTanggungan === st
                            ? 'var(--accent-primary)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      {st === 'Aktif Ditanggung' ? 'Aktif' : 'Nonaktif'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Keterangan (Opsional)
              </label>
              <input
                type="text"
                value={editingItem.keterangan || ''}
                onChange={(e) => setEditingItem({ ...editingItem, keterangan: e.target.value })}
                placeholder="Contoh: Pelajar SD / Balita / Domisili ikut orang tua"
                className="input-field w-full px-3 py-2"
              />
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
};
