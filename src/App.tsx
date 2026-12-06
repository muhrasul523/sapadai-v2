import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell, ROLE_LABELS, SIDEBAR_NAV_ITEMS } from './components/AppShell';
import { LoginModal } from './components/LoginModal';
import { OfflineIndicator } from './components/PWAInstallControl';
import { PublicLandingPage } from './components/PublicLandingPage';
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
  NumberCheckEntry,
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

  // Super Admin Control Center State (Wapisender, Grup WA, AI RAG, Multi-Key Quota, Logs)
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
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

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

  const handleSelectSession = (role: UserRole, userId?: string) => {
    const resolvedId = userId || getDefaultUserIdForRole(role, snapshot.users);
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
      setActiveMenu('cek_nomor');
      showToast(`${incoming.length} nomor peserta grup dikirim ke Cek Nomor WA.`);
    },
    [showToast]
  );

  // Cross-module pipeline: NumberChecker -> WaGroups (Create Group Anti-Ban)
  const handleSendActiveToGroupCreator = useCallback(
    (activeEntries: NumberCheckEntry[]) => {
      setIncomingVerifiedForGroup(activeEntries);
      setActiveMenu('grup_wa');
      showToast(`${activeEntries.length} nomor WA aktif diteruskan ke pembuat Grup Anti-Ban.`);
    },
    [showToast]
  );

  const handleClearIncomingNumbers = useCallback(() => {
    setIncomingVerifiedForGroup([]);
  }, []);

  // Mutation handlers wired through apiService
  const handleSaveUser = async (user: UserAccount) => {
    const next = await apiService.upsertUser(user);
    setSnapshot(next);
  };

  const handleSaveReport = async (report: MonthlyReport) => {
    const next = await apiService.upsertReport(report);
    setSnapshot(next);
  };

  const handleSaveKafalah = async (record: KafalahRecord) => {
    const next = await apiService.upsertKafalah(record);
    setSnapshot(next);
  };

  const handleSaveLeave = async (leave: LeaveRequest) => {
    const next = await apiService.upsertLeave(leave);
    setSnapshot(next);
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
    const res = await apiService.bootstrap();
    setSnapshot(res.data);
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

  return (
    <>
      {session.role === 'public' ? (
        <PublicLandingPage
          documents={snapshot.documents}
          contacts={snapshot.contacts}
          onOpenLogin={() => setLoginModalOpen(true)}
          theme={theme}
          setTheme={setTheme}
          mode={mode}
          toggleMode={toggleMode}
        />
      ) : (
        <AppShell
          role={session.role}
          currentUser={currentUser}
          activeMenu={activeMenu}
          onSelectMenu={setActiveMenu}
          onSwitchOwnRole={handleSwitchOwnRole}
          onOpenRoleSwitcher={() => setLoginModalOpen(true)}
          onLogoutToPublic={() => handleSelectSession('public')}
          activeGroupJob={activeGroupJob}
          theme={theme}
          setTheme={setTheme}
          mode={mode}
          toggleMode={toggleMode}
        >
          {activeMenu === 'dashboard' && (
            <DashboardModule
              role={session.role}
              currentUser={currentUser}
              scopedUsers={scopedUsers}
              scopedReports={scopedReports}
              scopedKafalah={scopedKafalah}
              scopedLeaves={scopedLeaves}
              onNavigate={setActiveMenu}
            />
          )}

          {activeMenu === 'akun' && (
            <AccountManagementView
              currentUser={currentUser}
              onUpdateUser={handleSaveUser}
              onToast={showToast}
            />
          )}

          {activeMenu === 'profil' && (
            <ProfileManagementView
              role={session.role}
              currentUser={currentUser}
              scopedUsers={scopedUsers}
              onUpdateUser={handleSaveUser}
              onToast={showToast}
            />
          )}

          {activeMenu === 'laporan' && (
            <ReportSubmitView
              currentUser={currentUser}
              onSubmitReport={handleSaveReport}
              onNavigateStatus={() => setActiveMenu('status_laporan')}
              onToast={showToast}
            />
          )}

          {activeMenu === 'status_laporan' && (
            <ReportStatusView
              role={session.role}
              currentUser={currentUser}
              reports={scopedReports}
              onVerifyReport={handleSaveReport}
              onToast={showToast}
            />
          )}

          {activeMenu === 'kinerja_kafalah' && (
            <KafalahModule
              role={session.role}
              scopedUsers={scopedUsers}
              records={scopedKafalah}
              onSaveRecord={handleSaveKafalah}
              onToast={showToast}
            />
          )}

          {activeMenu === 'perizinan' && (
            <LeaveModuleView
              role={session.role}
              currentUser={currentUser}
              leaves={scopedLeaves}
              onSaveLeave={handleSaveLeave}
              onToast={showToast}
            />
          )}

          {activeMenu === 'dokumen' && (
            <DocumentsModuleView
              role={session.role}
              currentUser={currentUser}
              documents={snapshot.documents}
              onSaveDocument={handleSaveDocument}
              onDeleteDocument={handleDeleteDocument}
              onToast={showToast}
            />
          )}

          {activeMenu === 'narahubung' && (
            <ContactsModuleView
              role={session.role}
              contacts={snapshot.contacts}
              onSaveContact={handleSaveContact}
              onToast={showToast}
            />
          )}

          {activeMenu === 'manajemen_role_sk' && (
            <RoleAndSKModule
              role={session.role}
              allUsers={snapshot.users}
              scopedUsers={scopedUsers}
              onSaveUser={handleSaveUser}
              onToast={showToast}
            />
          )}

          {/* === SUPER ADMIN EXCLUSIVE CONTROL CENTER === */}
          {/* Keep WaGroupsModule mounted whenever role === 'super_admin' so Anti-Ban batch jobs continue uninterrupted across tabs */}
          {session.role === 'super_admin' && (
            <div className={activeMenu === 'grup_wa' ? 'block' : 'hidden'}>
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
            </div>
          )}

          {session.role === 'super_admin' && activeMenu === 'cek_nomor' && (
            <NumberCheckerModule
              entries={numberCheckEntries}
              setEntries={setNumberCheckEntries}
              users={snapshot.users}
              groups={suite.groups}
              onSendActiveToGroupCreator={handleSendActiveToGroupCreator}
              onToast={showToast}
            />
          )}

          {session.role === 'super_admin' && activeMenu === 'ai_rag' && (
            <AiRagBotModule
              suite={suite}
              onUpdateSuite={handleUpdateSuite}
              onToast={showToast}
            />
          )}

          {session.role === 'super_admin' && activeMenu === 'kuota_apikey' && (
            <QuotaApiKeyModule
              suite={suite}
              onUpdateSuite={handleUpdateSuite}
              onOpenGatewaySettings={() => setActiveMenu('konfigurasi_gas')}
              onToast={showToast}
            />
          )}

          {session.role === 'super_admin' && activeMenu === 'riwayat_log' && (
            <BotLogsDiagnosticsModule
              suite={suite}
              onUpdateSuite={handleUpdateSuite}
              onToast={showToast}
            />
          )}

          {session.role === 'super_admin' && activeMenu === 'konfigurasi_gas' && (
            <BackendConfigModule
              suite={suite}
              onUpdateSuite={handleUpdateSuite}
              onReloadData={handleReloadData}
              onResetSampleData={handleResetSampleData}
              onResetSuperAdminSuite={handleResetSuperAdminSuite}
              onToast={showToast}
            />
          )}
        </AppShell>
      )}

      <LoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        users={snapshot.users}
        currentRole={session.role}
        onSelectSession={handleSelectSession}
      />

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-xl border max-w-[92vw] text-center"
          style={{
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--accent-on-primary)',
            borderColor: 'rgba(255,255,255,0.18)',
          }}
        >
          {toast}
        </div>
      )}
    </>
  );
}
