import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw, Save, ShieldCheck, Users } from 'lucide-react';
import type {
  AdminAccount,
  WaAdminFeatureFlags,
  WaAdminFeatureKey,
  WaAdminPermissionConfig,
} from '../../types/sapadai';
import {
  normalizeWaPermissionConfig,
  WA_ADMIN_FEATURE_META,
} from '../../utils/waNumberValidation';

interface WaAdminAccessTabProps {
  admins: AdminAccount[];
  config: WaAdminPermissionConfig;
  onSave: (nextConfig: WaAdminPermissionConfig) => Promise<{ ok: boolean; error?: string }>;
  onToast: (msg: string) => void;
}

export const WaAdminAccessTab: React.FC<WaAdminAccessTabProps> = ({
  admins,
  config,
  onSave,
  onToast,
}) => {
  const [draft, setDraft] = useState<WaAdminPermissionConfig>(() => normalizeWaPermissionConfig(config));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(normalizeWaPermissionConfig(config));
  }, [config]);

  const eligibleAdmins = useMemo(
    () => admins.filter((a) => a.role === 'admin' || a.role === 'admin_muslimah'),
    [admins]
  );

  const toggleDefaultFeature = (key: WaAdminFeatureKey) => {
    setDraft((prev) => ({
      ...prev,
      defaultAdminPermissions: {
        ...prev.defaultAdminPermissions,
        [key]: !prev.defaultAdminPermissions[key],
      },
    }));
  };

  const toggleCustomModeForAdmin = (adminId: string, enableCustom: boolean) => {
    setDraft((prev) => {
      const nextByAdmin = { ...prev.byAdminId };
      if (enableCustom) {
        nextByAdmin[adminId] = { ...prev.defaultAdminPermissions };
      } else {
        delete nextByAdmin[adminId];
      }
      return { ...prev, byAdminId: nextByAdmin };
    });
  };

  const toggleAdminFeature = (adminId: string, key: WaAdminFeatureKey) => {
    setDraft((prev) => {
      const base: WaAdminFeatureFlags =
        prev.byAdminId[adminId] || { ...prev.defaultAdminPermissions };
      return {
        ...prev,
        byAdminId: {
          ...prev.byAdminId,
          [adminId]: {
            ...base,
            [key]: !base[key],
          },
        },
      };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await onSave(draft);
      if (res.ok) {
        onToast('Hak akses menu WhatsApp untuk Admin berhasil disimpan.');
      } else {
        onToast(res.error || 'Gagal menyimpan hak akses menu WhatsApp.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Default Permissions Card */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-base flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck className="w-5 h-5 text-[#00a884]" />
              Pengaturan Hak Akses Menu WhatsApp untuk Admin
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Tentukan fitur WhatsApp apa saja yang boleh dibuka oleh Admin &amp; Admin Muslimah. Pengaturan Token WAGate dan Hak Akses ini selalu khusus Super Admin.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="btn-primary text-xs"
            style={{ backgroundColor: '#00a884', color: '#ffffff' }}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Simpan Hak Akses
          </button>
        </div>

        <div className="surface-muted p-4 rounded-xl space-y-3">
          <div className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
            1. Hak Akses Bawaan (Default) Semua Admin
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {WA_ADMIN_FEATURE_META.map((feat) => {
              const on = draft.defaultAdminPermissions[feat.key];
              return (
                <label
                  key={feat.key}
                  className="surface-card p-3 rounded-xl flex items-start justify-between gap-2.5 cursor-pointer"
                  style={{ borderColor: on ? '#00a884' : undefined }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      {feat.label}
                    </div>
                    <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                      {feat.description}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-[#00a884] shrink-0"
                    checked={on}
                    onChange={() => toggleDefaultFeature(feat.key)}
                  />
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Per-Admin Custom Overrides */}
      <div className="surface-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="font-bold text-sm flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Users className="w-4 h-4 text-[#00a884]" />
              2. Pengaturan Khusus Per Akun Admin ({eligibleAdmins.length})
            </h4>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Secara bawaan setiap Admin mengikuti pengaturan default di atas. Aktifkan mode "Atur Khusus" bila ingin memberi izin berbeda untuk Admin tertentu.
            </p>
          </div>
        </div>

        {eligibleAdmins.length === 0 ? (
          <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Belum ada akun Admin / Admin Muslimah terdaftar.
          </div>
        ) : (
          <div className="space-y-3">
            {eligibleAdmins.map((adm) => {
              const hasCustom = Boolean(draft.byAdminId[adm.id]);
              const flags = draft.byAdminId[adm.id] || draft.defaultAdminPermissions;
              return (
                <div key={adm.id} className="surface-muted p-3.5 rounded-xl space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                        {adm.nama}{' '}
                        <span className="font-normal text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          ({adm.role === 'admin_muslimah' ? 'Admin Muslimah' : 'Admin Ikhwan'} · {adm.id})
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {hasCustom ? (
                        <button
                          type="button"
                          onClick={() => toggleCustomModeForAdmin(adm.id, false)}
                          className="btn-secondary text-[11px] py-1 px-2.5"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Kembalikan ke Default
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleCustomModeForAdmin(adm.id, true)}
                          className="btn-secondary text-[11px] py-1 px-2.5 text-[#00a884]"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Atur Khusus Admin Ini
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {WA_ADMIN_FEATURE_META.map((feat) => {
                      const active = flags[feat.key];
                      return (
                        <label
                          key={feat.key}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            hasCustom ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'
                          } ${
                            active
                              ? 'bg-[#00a884]/15 border-[#00a884] text-[#008069] dark:text-[#25d366]'
                              : 'bg-white/60 dark:bg-black/20 border-transparent'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!hasCustom}
                            checked={active}
                            onChange={() => toggleAdminFeature(adm.id, feat.key)}
                            className="accent-[#00a884]"
                          />
                          {feat.label}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
