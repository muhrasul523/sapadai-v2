import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AppShell, ROLE_LABELS, SIDEBAR_NAV_ITEMS } from './components/AppShell';
import { LoginModal } from './components/LoginModal';
import { OfflineIndicator } from './components/PWAInstallControl';
import { PublicLandingPage } from './components/PublicLandingPage';
import { SmartLoader } from './components/SmartLoader';
import {
  SMOOTH_EASE,
  SmoothPageSlide,
  TopTransitionBar,
} from './components/SmoothTransition';
import { useTheme } from './hooks/useTheme';
import {
  AccountManagementView,
  ProfileManagementView,
} from './modules/AccountProfileModule';
import { BackendConfigModule } from './modules/BackendConfigModule';
import { DashboardModule } from './modules/DashboardModule';
import { KafalahModule } from './modules/KafalahModule';
import {
  ContactsModuleView,
  DocumentsModuleView,
  LeaveModuleView,
} from './modules/LeaveDocumentsContactsModule';
import { ReportStatusView, ReportSubmitView } from './modules/ReportsModule';
import { RoleAndSKModule } from './modules/RoleAndSKModule';
import { AiRagBotModule } from './modules/superadmin/AiRagBotModule';
import { BotLogsDiagnosticsModule } from './modules/superadmin/BotLogsDiagnosticsModule';
import { NumberCheckerModule } from './modules/superadmin/NumberCheckerModule';
import { QuotaApiKeyModule } from './modules/superadmin/QuotaApiKeyModule';
import { WaGroupsModule } from './modules/superadmin/WaGroupsModule';
import {
  apiService,
  filterRecordsByRole,
  filterUsersByRole,
} from './services/apiService';
import { sendDualNotification } from './services/notificationService';
import { superAdminService } from './services/superAdminService';
import type {
  ActiveGroupJobBanner,
  AuthRole,
  ContactPerson,
  DocumentItem,
  KafalahRecord,
  LeaveRequest,
  MenuKey,
  MonthlyReport,
  NotificationLogEntry,
  NumberCheckEntry,
  PlacementUnitItem,
  SapadaiStateSnapshot,
  SuperAdminSuiteState,
  UserAccount,
  UserRole,
} from './types/sapadai';

const SESSION_KEY = 'sapadai_session_v1';

interface SavedSession {
  role: UserRole;
  userId: string;
}

function getDefaultUserIdForRole(role: UserRole, users: UserAccount[]): string {
  if (role === 'public') return '';
  const primaryMatch = users.find((u) => u.role === role);
  if (primaryMatch) return primaryMatch.id;
  const multiMatch = users.find((u) => Array.isArray(u.roles) && u.roles.includes(role));
  return multiMatch?.id || users[0]?.id || '';
}

export default function App() {
  const { theme, setTheme, mode, toggleMode } = useTheme();

  const [snapshot, setSnapshot] = useState<SapadaiStateSnapshot>(() =>
    apiService.loadLocalSnapshot()
  );

  // Super Admin Control Center State (Wapisender, Grup WA, AI RAG, Multi-Key Quota, Logs, Email Alias)
  const [suite, setSuite] = useState<SuperAdminSuiteState>(() =>
    superAdminService.loadSuite()
  );

  // Browser-memory only queue for Number Checker (per Modul 06: avoid localStorage bloat)
  const [numberCheckEntries, setNumberCheckEntries] = useState<NumberCheckEntry[]>([]);
  const [incomingVerifiedForGroup, setIncomingVerifiedForGroup] = useState<NumberCheckEntry[]>([]);
  const [activeGroupJob, setActiveGroupJob] = useState<ActiveGroupJobBanner | null>(null);

  const [session, setSession] = useState<SavedSession>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedSession;
        if (parsed?.role) return parsed;
      }
    } catch {
      // ignore
    }
    return { role: 'super_admin', userId: 'SUP-001' };
  });

  const [activeMenu, setActiveMenu] = useState<MenuKey>('dashboard');
  const [slideDir, setSlideDir] = useState<number>(1);
  const [navTransitioning, setNavTransitioning] = useState(false);
  const [syncingOverlay, setSyncingOverlay] = useState<{ active: boolean; label: string; seed: number }>({
    active: false,
    label: '',
    seed: 0,
  });
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const navTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Smooth directional menu selection
  const handleSelectMenu = useCallback(
    (nextMenu: MenuKey) => {
      if (nextMenu === activeMenu) return;
      const oldIdx = SIDEBAR_NAV_ITEMS.findIndex((i) => i.key === activeMenu);
      const newIdx = SIDEBAR_NAV_ITEMS.findIndex((i) => i.key === nextMenu);
      setSlideDir(newIdx >= oldIdx ? 1 : -1);
      setActiveMenu(nextMenu);
      setNavTransitioning(true);
      if (navTimerRef.current) window.clearTimeout(navTimerRef.current);
      navTimerRef.current = window.setTimeout(() => setNavTransitioning(false), 320);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeMenu]
  );

  // Initial bootstrap (syncs from GAS if enabled in BackendConfig)
  useEffect(() => {
    apiService.bootstrap().then((res) => {
      setSnapshot(res.data);
      if (res.notice) showToast(res.notice);
    });
  }, [showToast]);

  // Persist active session
  useEffect(() => {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
  }, [session]);

  const handleUpdateSuite = useCallback(
    (updater: (prev: SuperAdminSuiteState) => SuperAdminSuiteState) => {
      setSuite((prev) => {
        const next = updater(prev);
        superAdminService.saveSuite(next);
        return next;
      });
    },
    []
  );

  const handleAppendNotificationLog = useCallback(
    (entry: NotificationLogEntry) => {
      handleUpdateSuite((prev) => ({
        ...prev,
        notificationLogs: [entry, ...(prev.notificationLogs || [])].slice(0, 60),
      }));
    },
    [handleUpdateSuite]
  );

  const currentUser: UserAccount = useMemo(() => {
    const byId = snapshot.users.find((u) => u.id === session.userId);
    if (byId) return byId;
    const byRole = snapshot.users.find((u) => u.role === session.role);
    return byRole || snapshot.users[0];
  }, [snapshot.users, session.userId, session.role]);

  // Keep activeMenu valid when switching roles
  useEffect(() => {
    if (session.role === 'public') return;
    const allowed = SIDEBAR_NAV_ITEMS.filter((item) =>
      item.roles.includes(session.role as AuthRole)
    ).map((i) => i.key);
    if (!allowed.includes(activeMenu)) {
      setActiveMenu('dashboard');
    }
  }, [session.role, activeMenu]);

  // Strictly RBAC-scoped data views
  const scopedUsers = useMemo(
    () => filterUsersByRole(snapshot.users, session.role, currentUser?.id || ''),
    [snapshot.users, session.role, currentUser?.id]
  );

  const scopedReports = useMemo(
    () => filterRecordsByRole(snapshot.reports, session.role, currentUser?.id || ''),
    [snapshot.reports, session.role, currentUser?.id]
  );

  const scopedKafalah = useMemo(
    () => filterRecordsByRole(snapshot.kafalah, session.role, currentUser?.id || ''),
    [snapshot.kafalah, session.role, currentUser?.id]
  );

  const scopedLeaves = useMemo(
    () => filterRecordsByRole(snapshot.leaves, session.role, currentUser?.id || ''),
    [snapshot.leaves, session.role, currentUser?.id]
  );

  const triggerBriefLoader = useCallback((label: string, durationMs = 360) => {
    setSyncingOverlay((prev) => ({ active: true, label, seed: prev.seed + 1 }));
    window.setTimeout(() => {
      setSyncingOverlay((prev) => ({ ...prev, active: false }));
    }, durationMs);
  }, []);

  const handleSelectSession = (role: UserRole, userId?: string) => {
    const resolvedId = userId || getDefaultUserIdForRole(role, snapshot.users);
    triggerBriefLoader(
      role === 'public'
        ? 'Membuka Halaman Publik SAPADAI...'
        : `Menyiapkan ruang kerja ${ROLE_LABELS[role]}...`,
      380
    );
    setSession({ role, userId: resolvedId });
    setActiveMenu('dashboard');
    showToast(
      role === 'public'
        ? 'Berpindah ke tampilan Halaman Publik (tanpa login).'
        : `Masuk sebagai ${ROLE_LABELS[role]} (${resolvedId}).`
    );
  };

  // Seamless 1-click role switching under the SAME ID (when ID holds multiple roles)
  const handleSwitchOwnRole = (nextRole: AuthRole) => {
    const allowedRoles =
      Array.isArray(currentUser.roles) && currentUser.roles.length > 0
        ? currentUser.roles
        : [currentUser.role];
    if (!allowedRoles.includes(nextRole)) {
      showToast('ID Anda tidak memiliki hak akses untuk peran tersebut.');
      return;
    }
    triggerBriefLoader(`Berpindah peran ke ${ROLE_LABELS[nextRole]}...`, 340);
    setSession((prev) => ({ ...prev, role: nextRole }));
    showToast(`Akses aktif ID ${currentUser.id} berpindah ke ${ROLE_LABELS[nextRole]}.`);
  };

  // Cross-module pipeline: WaGroups -> NumberChecker
  const handleSendToNumberChecker = useCallback(
    (incoming: NumberCheckEntry[]) => {
      setNumberCheckEntries((prev) => {
        const seen = new Set(prev.map((e) => e.phone));
        const next = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.phone)) {
            seen.add(item.phone);
            next.push(item);
          }
        }
        return next;
      });
      handleSelectMenu('cek_nomor');
      showToast(`${incoming.length} nomor peserta grup dikirim ke Cek Nomor WA.`);
    },
    [handleSelectMenu, showToast]
  );

  // Cross-module pipeline: NumberChecker -> WaGroups (Create Group Anti-Ban)
  const handleSendActiveToGroupCreator = useCallback(
    (activeEntries: NumberCheckEntry[]) => {
      setIncomingVerifiedForGroup(activeEntries);
      handleSelectMenu('grup_wa');
      showToast(`${activeEntries.length} nomor WA aktif diteruskan ke pembuat Grup Anti-Ban.`);
    },
    [handleSelectMenu, showToast]
  );

  const handleClearIncomingNumbers = useCallback(() => {
    setIncomingVerifiedForGroup([]);
  }, []);

  // Mutation handlers wired through apiService + Dual Email (lajnahdai.dpp@gmail.com) & WA notifications
  const handleSaveUser = async (user: UserAccount) => {
    const next = await apiService.upsertUser(user);
    setSnapshot(next);
  };

  const handleSavePlacement = async (params: {
    user: UserAccount;
    previousId?: string;
    recordHistory: boolean;
  }) => {
    const next = await apiService.savePlacementMutation(params);
    setSnapshot(next);
    if (params.previousId && params.previousId === session.userId && params.previousId !== params.user.id) {
      setSession((prev) => ({ ...prev, userId: params.user.id }));
    }
  };

  const handleBatchImportPlacements = async (
    rows: UserAccount[]
  ): Promise<{ added: number; updated: number }> => {
    const res = await apiService.batchImportPlacements(rows);
    setSnapshot(res.snapshot);
    return { added: res.added, updated: res.updated };
  };

  const handleSaveUnit = async (unit: PlacementUnitItem) => {
    const next = await apiService.upsertUnit(unit);
    setSnapshot(next);
  };

  const handleDeleteUnit = async (unitName: string) => {
    const next = await apiService.deleteUnit(unitName);
    setSnapshot(next);
  };

  const handleSaveReport = async (report: MonthlyReport) => {
    const next = await apiService.upsertReport(report);
    setSnapshot(next);

    if (
      suite.gateway.emailNotificationEnabled !== false &&
      suite.gateway.notifyEmailOnReport !== false &&
      (report.status === 'Diverifikasi' || report.status === 'Revisi' || report.status === 'Ditolak')
    ) {
      const targetUser = next.users.find((u) => u.id === report.userId);
      if (targetUser) {
        const res = await sendDualNotification({
          recipientName: targetUser.namaLengkap,
          recipientEmail: targetUser.email,
          recipientWa: targetUser.whatsapp,
          subject: `[SAPADAI] Status Laporan Kinerja ${report.periodeBulan}: ${report.status}`,
          bodyText: `Assalamualaikum ${targetUser.namaLengkap}, laporan kinerja bulan ${report.periodeBulan} berstatus ${report.status}${report.nilaiKinerja ? ` (Nilai: ${report.nilaiKinerja})` : ''}. Catatan: ${report.catatanVerifikator || '-'}.`,
          category: 'Laporan Kinerja',
          gateway: suite.gateway,
        });
        handleAppendNotificationLog(res.logEntry);
      }
    }
  };

  const handleSaveKafalah = async (record: KafalahRecord) => {
    const next = await apiService.upsertKafalah(record);
    setSnapshot(next);

    if (
      suite.gateway.emailNotificationEnabled !== false &&
      suite.gateway.notifyEmailOnKafalah !== false &&
      record.statusPenyaluran === 'Tersalurkan'
    ) {
      const targetUser = next.users.find((u) => u.id === record.userId);
      if (targetUser) {
        const res = await sendDualNotification({
          recipientName: targetUser.namaLengkap,
          recipientEmail: targetUser.email,
          recipientWa: targetUser.whatsapp,
          subject: `[SAPADAI] Penyaluran Kafalah Periode ${record.periodeBulan}`,
          bodyText: `Assalamualaikum ${targetUser.namaLengkap}, kafalah periode ${record.periodeBulan} sebesar Rp ${record.totalDiterima.toLocaleString('id-ID')} berstatus Tersalurkan.`,
          category: 'Kafalah',
          gateway: suite.gateway,
        });
        handleAppendNotificationLog(res.logEntry);
      }
    }
  };

  const handleSaveLeave = async (leave: LeaveRequest) => {
    const next = await apiService.upsertLeave(leave);
    setSnapshot(next);

    if (
      suite.gateway.emailNotificationEnabled !== false &&
      suite.gateway.notifyEmailOnLeave !== false &&
      (leave.status === 'Disetujui' || leave.status === 'Ditolak')
    ) {
      const targetUser = next.users.find((u) => u.id === leave.userId);
      if (targetUser) {
        const res = await sendDualNotification({
          recipientName: targetUser.namaLengkap,
          recipientEmail: targetUser.email,
          recipientWa: targetUser.whatsapp,
          subject: `[SAPADAI] Keputusan ${leave.jenisPengajuan}: ${leave.status}`,
          bodyText: `Assalamualaikum ${targetUser.namaLengkap}, pengajuan ${leave.jenisPengajuan} (${leave.tanggalMulai} s.d. ${leave.tanggalSelesai}) telah ${leave.status}. Catatan: ${leave.catatanKeputusan || '-'}.`,
          category: 'Perizinan',
          gateway: suite.gateway,
        });
        handleAppendNotificationLog(res.logEntry);
      }
    }
  };

  const handleSaveDocument = async (doc: DocumentItem) => {
    const next = await apiService.upsertDocument(doc);
    setSnapshot(next);
  };

  const handleDeleteDocument = async (docId: string) => {
    const next = await apiService.deleteDocument(docId);
    setSnapshot(next);
  };

  const handleSaveContact = async (contact: ContactPerson) => {
    const next = await apiService.upsertContact(contact);
    setSnapshot(next);
  };

  const handleReloadData = async () => {
    setSyncingOverlay((prev) => ({
      active: true,
      label: 'Menyinkronkan data dari Google Apps Script...',
      seed: prev.seed + 1,
    }));
    const res = await apiService.bootstrap();
    setSnapshot(res.data);
    setSyncingOverlay((prev) => ({ ...prev, active: false }));
    showToast(
      res.source === 'gas'
        ? 'Data berhasil disinkronkan dari Google Apps Script.'
        : res.notice || 'Data lokal dimuat ulang.'
    );
  };

  const handleResetSampleData = () => {
    const fresh = apiService.resetSampleData();
    setSnapshot(fresh);
    showToast('Data simulasi SAPADAI berhasil dikembalikan ke data awal.');
  };

  const handleResetSuperAdminSuite = () => {
    const fresh = superAdminService.resetSuite();
    setSuite(fresh);
    setNumberCheckEntries([]);
    showToast('Data Bot, Wapisender, RAG, & Grup WA dikembalikan ke simulasi awal.');
  };

  const handlePasswordResetFromModal = async (userId: string) => {
    const u = snapshot.users.find((x) => x.id === userId);
    if (!u) return;
    await handleSaveUser({
      ...u,
      passwordUpdatedAt: new Date().toISOString().slice(0, 10),
    });
    showToast(`Kata sandi ${u.namaLengkap} (${u.id}) berhasil diperbarui melalui token 5 menit.`);
  };

  const renderActiveStandardModule = () => {
    if (session.role === 'public') return null;

    switch (activeMenu) {
      case 'dashboard':
        return (
          <DashboardModule
            role={session.role}
            currentUser={currentUser}
            scopedUsers={scopedUsers}
            scopedReports={scopedReports}
            scopedKafalah={scopedKafalah}
            scopedLeaves={scopedLeaves}
            onNavigate={handleSelectMenu}
          />
        );
      case 'akun':
        return (
          <AccountManagementView
            currentUser={currentUser}
            gateway={suite.gateway}
            onUpdateUser={handleSaveUser}
            onNotificationLogged={handleAppendNotificationLog}
            onToast={showToast}
          />
        );
      case 'profil':
        return (
          <ProfileManagementView
            role={session.role}
            currentUser={currentUser}
            scopedUsers={scopedUsers}
            onUpdateUser={handleSaveUser}
            onToast={showToast}
          />
        );
      case 'laporan':
        return (
          <ReportSubmitView
            currentUser={currentUser}
            onSubmitReport={handleSaveReport}
            onNavigateStatus={() => handleSelectMenu('status_laporan')}
            onToast={showToast}
          />
        );
      case 'status_laporan':
        return (
          <ReportStatusView
            role={session.role}
            currentUser={currentUser}
            reports={scopedReports}
            onVerifyReport={handleSaveReport}
            onToast={showToast}
          />
        );
      case 'kinerja_kafalah':
        return (
          <KafalahModule
            role={session.role}
            scopedUsers={scopedUsers}
            records={scopedKafalah}
            onSaveRecord={handleSaveKafalah}
            onToast={showToast}
          />
        );
      case 'perizinan':
        return (
          <LeaveModuleView
            role={session.role}
            currentUser={currentUser}
            leaves={scopedLeaves}
            onSaveLeave={handleSaveLeave}
            onToast={showToast}
          />
        );
      case 'dokumen':
        return (
          <DocumentsModuleView
            role={session.role}
            currentUser={currentUser}
            documents={snapshot.documents}
            onSaveDocument={handleSaveDocument}
            onDeleteDocument={handleDeleteDocument}
            onToast={showToast}
          />
        );
      case 'narahubung':
        return (
          <ContactsModuleView
            role={session.role}
            contacts={snapshot.contacts}
            onSaveContact={handleSaveContact}
            onToast={showToast}
          />
        );
      case 'manajemen_role_sk':
        return (
          <RoleAndSKModule
            role={session.role}
            currentUser={currentUser}
            allUsers={snapshot.users}
            scopedUsers={scopedUsers}
            units={snapshot.units || []}
            placementHistory={snapshot.placementHistory || []}
            onSaveUser={handleSaveUser}
            onSavePlacement={handleSavePlacement}
            onBatchImportPlacements={handleBatchImportPlacements}
            onSaveUnit={handleSaveUnit}
            onDeleteUnit={handleDeleteUnit}
            onToast={showToast}
          />
        );
      case 'cek_nomor':
        return session.role === 'super_admin' ? (
          <NumberCheckerModule
            entries={numberCheckEntries}
            setEntries={setNumberCheckEntries}
            users={snapshot.users}
            groups={suite.groups}
            onSendActiveToGroupCreator={handleSendActiveToGroupCreator}
            onToast={showToast}
          />
        ) : null;
      case 'ai_rag':
        return session.role === 'super_admin' ? (
          <AiRagBotModule
            suite={suite}
            onUpdateSuite={handleUpdateSuite}
            onToast={showToast}
          />
        ) : null;
      case 'kuota_apikey':
        return session.role === 'super_admin' ? (
          <QuotaApiKeyModule
            suite={suite}
            onUpdateSuite={handleUpdateSuite}
            onOpenGatewaySettings={() => handleSelectMenu('konfigurasi_gas')}
            onToast={showToast}
          />
        ) : null;
      case 'riwayat_log':
        return session.role === 'super_admin' ? (
          <BotLogsDiagnosticsModule
            suite={suite}
            onUpdateSuite={handleUpdateSuite}
            onToast={showToast}
          />
        ) : null;
      case 'konfigurasi_gas':
        return session.role === 'super_admin' ? (
          <BackendConfigModule
            suite={suite}
            onUpdateSuite={handleUpdateSuite}
            onReloadData={handleReloadData}
            onResetSampleData={handleResetSampleData}
            onResetSuperAdminSuite={handleResetSuperAdminSuite}
            onToast={showToast}
          />
        ) : null;
      default:
        return null;
    }
  };

  return (
    <>
      <TopTransitionBar active={navTransitioning || syncingOverlay.active} />

      <AnimatePresence mode="wait" initial={false}>
        {session.role === 'public' ? (
          <motion.div
            key="portal-public"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: SMOOTH_EASE }}
          >
            <PublicLandingPage
              documents={snapshot.documents}
              contacts={snapshot.contacts}
              onOpenLogin={() => setLoginModalOpen(true)}
              theme={theme}
              setTheme={setTheme}
              mode={mode}
              toggleMode={toggleMode}
            />
          </motion.div>
        ) : (
          <motion.div
            key="portal-authenticated"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: SMOOTH_EASE }}
          >
            <AppShell
              role={session.role}
              currentUser={currentUser}
              activeMenu={activeMenu}
              onSelectMenu={handleSelectMenu}
              onSwitchOwnRole={handleSwitchOwnRole}
              onOpenRoleSwitcher={() => setLoginModalOpen(true)}
              onLogoutToPublic={() => handleSelectSession('public')}
              activeGroupJob={activeGroupJob}
              theme={theme}
              setTheme={setTheme}
              mode={mode}
              toggleMode={toggleMode}
            >
              {/* Keep WaGroupsModule permanently mounted for Super Admin so Anti-Ban batch jobs continue uninterrupted while sliding smoothly */}
              {session.role === 'super_admin' && (
                <motion.div
                  initial={false}
                  animate={
                    activeMenu === 'grup_wa'
                      ? { opacity: 1, x: 0, display: 'block' }
                      : { opacity: 0, x: -12, transitionEnd: { display: 'none' } }
                  }
                  transition={{ duration: 0.25, ease: SMOOTH_EASE }}
                >
                  <WaGroupsModule
                    suite={suite}
                    users={snapshot.users}
                    onUpdateSuite={handleUpdateSuite}
                    onSendToNumberChecker={handleSendToNumberChecker}
                    incomingVerifiedNumbers={incomingVerifiedForGroup}
                    onClearIncomingNumbers={handleClearIncomingNumbers}
                    onJobBannerChange={setActiveGroupJob}
                    onToast={showToast}
                  />
                </motion.div>
              )}

              {/* Silky-smooth directional sliding transition for all other views */}
              {activeMenu !== 'grup_wa' && (
                <SmoothPageSlide
                  pageKey={`${session.role}-${currentUser.id}-${activeMenu}`}
                  direction={slideDir}
                >
                  {renderActiveStandardModule()}
                </SmoothPageSlide>
              )}
            </AppShell>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Brief Rotating Per-Dai SmartLoader Toast Overlay during Role Switch / Sync */}
      <AnimatePresence>
        {syncingOverlay.active && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.22, ease: SMOOTH_EASE }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[65] surface-card px-4 py-2.5 shadow-xl border"
          >
            <SmartLoader
              userId={currentUser?.id || 'GUEST'}
              context="navigation"
              stepSeed={syncingOverlay.seed}
              size="sm"
              label={syncingOverlay.label}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <LoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        users={snapshot.users}
        currentRole={session.role}
        gateway={suite.gateway}
        onNotificationLogged={handleAppendNotificationLog}
        onPasswordResetSuccess={handlePasswordResetFromModal}
        onSelectSession={handleSelectSession}
      />

      <OfflineIndicator />

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast}
            role="status"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.24, ease: SMOOTH_EASE }}
            className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-xl border max-w-[92vw] text-center"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-on-primary)',
              borderColor: 'rgba(255,255,255,0.18)',
            }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
