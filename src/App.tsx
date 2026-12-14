import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  CalendarClock,
  ClipboardCheck,
  Eye,
  FileText,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, setAuthToken } from './lib/api';
import { formatArabicDateTime } from './lib/labels';
import type {
  AcademicStageItem,
  AuthUser,
  ClassItem,
  DashboardStats,
  DisciplinaryActionType,
  DisciplinaryCaseRecord,
  GradeItem,
  ParentItem,
  ParentNotificationItem,
  PermissionRecord,
  SectionItem,
  StaffItem,
  StudentItem,
  SubjectItem,
} from './types';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { PermissionsModule } from './components/PermissionsModule';
import { DisciplinaryModule } from './components/DisciplinaryModule';
import { ControlRoomModule } from './components/ControlRoomModule';
import { AcademicStructureAndSubjectsView } from './components/AcademicStructureAndSubjectsView';
import { SpecialistsModule } from './components/SpecialistsModule';
import { TeacherWorkspaceModule } from './components/TeacherWorkspaceModule';
import { SupervisorMonitorView } from './components/SupervisorMonitorView';
import { SupermarketModule } from './components/SupermarketModule';
import {
  ParentResultsView,
  StudentsDirectoryView,
} from './components/ParentResultsAndStudentsView';
import {
  AdminAndAuditView,
  VisitorsLogView,
} from './components/VisitorsAndAdminView';

export default function App() {
  const [authStatus, setAuthStatus] = useState<{
    checked: boolean;
    initialized: boolean;
    appMode: 'staging' | 'production';
    supabaseConnected: boolean;
  }>({
    checked: false,
    initialized: false,
    appMode: 'staging',
    supabaseConnected: false,
  });

  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  // Domain State
  const [loadingData, setLoadingData] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardStats | null>(null);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [academicStages, setAcademicStages] = useState<AcademicStageItem[]>([]);
  const [grades, setGrades] = useState<GradeItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [parents, setParents] = useState<ParentItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionRecord[]>([]);
  const [disciplinaryCases, setDisciplinaryCases] = useState<DisciplinaryCaseRecord[]>([]);
  const [disciplinaryActions, setDisciplinaryActions] = useState<DisciplinaryActionType[]>([]);
  const [notifications, setNotifications] = useState<ParentNotificationItem[]>([]);

  useEffect(() => {
    async function bootstrapCheck() {
      try {
        const status = await apiRequest<{
          initialized: boolean;
          appMode: 'staging' | 'production';
          supabaseConnected: boolean;
        }>('/api/auth/status');
        setAuthStatus({
          checked: true,
          initialized: status.initialized,
          appMode: status.appMode,
          supabaseConnected: status.supabaseConnected,
        });
        if (status.initialized) {
          try {
            const me = await apiRequest<{ user: AuthUser }>('/api/auth/me');
            setUser(me.user);
          } catch {
            // Not signed in yet
          }
        }
      } catch {
        setAuthStatus((prev) => ({ ...prev, checked: true }));
      }
    }
    bootstrapCheck();
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [dash, meta, notifs] = await Promise.all([
        apiRequest<DashboardStats>('/api/dashboard'),
        apiRequest<{
          sections: SectionItem[];
          academicStages: AcademicStageItem[];
          grades: GradeItem[];
          classes: ClassItem[];
          subjects: SubjectItem[];
          students: StudentItem[];
          staff: StaffItem[];
          parents: ParentItem[];
          disciplinaryActions: DisciplinaryActionType[];
          appMode: 'staging' | 'production';
          supabaseConnected: boolean;
        }>('/api/meta'),
        apiRequest<{ notifications: ParentNotificationItem[] }>('/api/notifications'),
      ]);
      setDashboard(dash);
      setSections(meta.sections);
      setAcademicStages(meta.academicStages || []);
      setGrades(meta.grades || []);
      setClasses(meta.classes);
      setSubjects(meta.subjects || []);
      setStudents(meta.students);
      setStaff(meta.staff);
      setParents(meta.parents);
      setDisciplinaryActions(meta.disciplinaryActions);
      setNotifications(notifs.notifications);
      setAuthStatus((prev) => ({
        ...prev,
        appMode: meta.appMode,
        supabaseConnected: meta.supabaseConnected,
      }));

      // Role-aware parallel fetches
      if (
        [
          'dr_dalia',
          'american_director',
          'private_director',
          'student_supervisor',
          'specialist',
          'reception',
          'parent',
          'student',
        ].includes(user.roleCode)
      ) {
        const permRes = await apiRequest<{ permissions: PermissionRecord[] }>('/api/permissions');
        setPermissions(permRes.permissions);
      } else {
        setPermissions([]);
      }

      if (!['teacher', 'control_room', 'subject_supervisor', 'supermarket_staff'].includes(user.roleCode)) {
        const discRes = await apiRequest<{ cases: DisciplinaryCaseRecord[] }>('/api/disciplinary');
        setDisciplinaryCases(discRes.cases);
      } else {
        setDisciplinaryCases([]);
      }
    } catch (err) {
      console.error('Failed refreshing workspace:', err);
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshWorkspace();
    }
  }, [user, refreshWorkspace]);

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setUser(null);
    setActiveTab('dashboard');
  };

  const markNotifRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' }).catch(() => {});
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  const navItems = useMemo(() => {
    if (!user) return [];
    const items: { id: string; label: string; icon: React.ReactNode }[] = [
      { id: 'dashboard', label: 'لوحة التحكم', icon: <LayoutDashboard className="w-4 h-4" /> },
    ];

    if (
      [
        'dr_dalia',
        'american_director',
        'private_director',
        'student_supervisor',
        'specialist',
        'reception',
        'parent',
        'student',
      ].includes(user.roleCode)
    ) {
      items.push({
        id: 'permissions',
        label: 'إدارة الأذونات',
        icon: <ClipboardCheck className="w-4 h-4" />,
      });
    }

    if (!['teacher', 'control_room', 'subject_supervisor', 'supermarket_staff'].includes(user.roleCode)) {
      items.push({
        id: 'disciplinary',
        label: 'الإجراءات التأديبية',
        icon: <ShieldAlert className="w-4 h-4" />,
      });
    }

    if (user.roleCode === 'specialist') {
      items.push({
        id: 'specialists',
        label: 'ملفات الأخصائي السرية',
        icon: <Lock className="w-4 h-4" />,
      });
    }

    if (user.roleCode === 'teacher') {
      items.push({
        id: 'teacher_tools',
        label: 'إنشاء PDF والمساعد الذكي',
        icon: <FileText className="w-4 h-4" />,
      });
    }

    if (user.roleCode === 'subject_supervisor') {
      items.push({
        id: 'supervisor_monitor',
        label: 'متابعة نشاط المعلمين',
        icon: <Eye className="w-4 h-4" />,
      });
    }

    if (
      ['dr_dalia', 'american_director', 'private_director', 'subject_supervisor'].includes(
        user.roleCode
      )
    ) {
      items.push({
        id: 'academic',
        label: 'المراحل والمواد والفصول',
        icon: <Layers className="w-4 h-4" />,
      });
    }

    if (['control_room', 'dr_dalia'].includes(user.roleCode)) {
      items.push({
        id: 'control',
        label: 'الكنترول والامتحانات',
        icon: <CalendarClock className="w-4 h-4" />,
      });
    }

    if (user.roleCode === 'supermarket_staff') {
      items.push({
        id: 'supermarket',
        label: 'السوبر ماركت المدرسي',
        icon: <ShoppingBag className="w-4 h-4" />,
      });
    }

    if (user.roleCode === 'parent' || user.roleCode === 'student') {
      items.push({
        id: 'parent_results',
        label: 'النتائج المعتمدة',
        icon: <Award className="w-4 h-4" />,
      });
    }

    if (!['control_room', 'supermarket_staff'].includes(user.roleCode)) {
      items.push({
        id: 'students',
        label: user.roleCode === 'parent' ? 'بيانات الأبناء' : 'الطلاب والفصول',
        icon: <GraduationCap className="w-4 h-4" />,
      });
    }

    if (['reception', 'dr_dalia', 'american_director', 'private_director'].includes(user.roleCode)) {
      items.push({
        id: 'visitors',
        label: 'سجل الزوار',
        icon: <Users className="w-4 h-4" />,
      });
    }

    if (['dr_dalia', 'american_director', 'private_director'].includes(user.roleCode)) {
      items.push({
        id: 'admin',
        label: 'الإدارة وسجل المراجعة',
        icon: <Settings className="w-4 h-4" />,
      });
    }

    return items;
  }, [user]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  if (!authStatus.checked) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center">
        <div className="text-center space-y-3">
          <img
            src="/assets/aistudio/GHE_9e3deda9.jpeg"
            alt="GHE"
            className="w-16 h-16 mx-auto rounded-full object-contain"
          />
          <p className="text-sm font-semibold text-[#14452F]">جاري تحميل بوابة مدارس جرين هايتس...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        supabaseConnected={authStatus.supabaseConnected}
        onAuthenticated={(u) => {
          setAuthStatus((prev) => ({ ...prev, initialized: true }));
          setUser(u);
          setActiveTab('dashboard');
        }}
      />
    );
  }

  const currentNavLabel = navItems.find((i) => i.id === activeTab)?.label || 'لوحة التحكم';

  return (
    <div className="min-h-screen bg-[#FAF9F6] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[265px] lg:shrink-0 bg-white border-l border-[#E2E5E1] no-print">
        <div className="p-5 border-b border-[#ECEEEB] flex items-center gap-3">
          <img
            src="/assets/aistudio/GHE_9e3deda9.jpeg"
            alt="Green Heights Egypt American Schools"
            className="w-12 h-12 rounded-full object-contain shrink-0"
          />
          <div dir="ltr" className="min-w-0 text-left">
            <h1 className="text-xs font-bold text-[#14452F] leading-snug">
              Green Heights Egypt
            </h1>
            <p className="text-[11px] text-slate-500 truncate">American Schools</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#14452F] text-white'
                    : 'text-[#14241C] hover:bg-[#F4F5F3]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#ECEEEB] space-y-3 bg-[#FAF9F6]">
          <div className="text-xs">
            <p className="font-bold text-[#14241C] truncate">{user.fullName}</p>
            <p className="text-slate-500 truncate mt-0.5">
              {user.roleNameAr}
              {user.departmentNameAr ? ` · ${user.departmentNameAr}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col z-10 shadow-2xl">
            <div className="p-4 border-b border-[#ECEEEB] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/GHE_9e3deda9.jpeg"
                  alt="GHE"
                  className="w-10 h-10 rounded-full object-contain"
                />
                <span dir="ltr" className="text-xs font-bold text-[#14452F]">
                  Green Heights Egypt
                </span>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)}>
                <X className="w-5 h-5 text-slate-600" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-semibold ${
                      active ? 'bg-[#14452F] text-white' : 'text-[#14241C] hover:bg-[#F4F5F3]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[#ECEEEB]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold text-red-700 bg-red-50 rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                تسجيل الخروج
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="bg-white border-b border-[#E2E5E1] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#E2E5E1] text-[#14452F]"
              aria-label="فتح القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-base sm:text-lg font-bold text-[#14452F] truncate">
              {currentNavLabel}
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            <button
              type="button"
              onClick={() => setNotifOpen((p) => !p)}
              className="relative p-2 rounded-lg border border-[#E2E5E1] bg-white hover:bg-[#FAF9F6] text-[#14452F]"
              aria-label="الإشعارات"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#14452F] text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute left-0 top-12 w-80 sm:w-96 bg-white border border-[#D8DDD8] rounded-xl shadow-xl z-40 overflow-hidden">
                <div className="px-4 py-3 bg-[#FAF9F6] border-b border-[#ECEEEB] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#14452F]">إشعارات النظام</span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-[#ECEEEB]">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      لا توجد إشعارات حاليًا.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => markNotifRead(n.id)}
                        className={`w-full text-right p-3.5 hover:bg-[#FAF9F6] block ${
                          !n.is_read ? 'bg-[#14452F]/[0.03]' : 'bg-white'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#14241C]">{n.title}</p>
                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                          {n.message}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono-num mt-1">
                          {formatArabicDateTime(n.created_at)}
                          {!n.is_read ? ' · غير مقروء' : ''}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              user={user}
              stats={dashboard}
              loading={loadingData}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'permissions' && (
            <PermissionsModule
              user={user}
              permissions={permissions}
              students={students}
              sections={sections}
              academicStages={academicStages}
              classes={classes}
              onRefresh={refreshWorkspace}
            />
          )}

          {activeTab === 'disciplinary' && !['teacher', 'control_room', 'subject_supervisor'].includes(user.roleCode) && (
            <DisciplinaryModule
              user={user}
              cases={disciplinaryCases}
              actions={disciplinaryActions}
              students={students}
              sections={sections}
              academicStages={academicStages}
              classes={classes}
              onRefresh={refreshWorkspace}
            />
          )}

          {activeTab === 'specialists' && user.roleCode === 'specialist' && (
            <SpecialistsModule user={user} students={students} staff={staff} />
          )}

          {activeTab === 'teacher_tools' && user.roleCode === 'teacher' && (
            <TeacherWorkspaceModule user={user} subjects={subjects} classes={classes} />
          )}

          {activeTab === 'supervisor_monitor' && user.roleCode === 'subject_supervisor' && (
            <SupervisorMonitorView />
          )}

          {activeTab === 'academic' && (
            <AcademicStructureAndSubjectsView
              user={user}
              sections={sections}
              stages={academicStages}
              grades={grades}
              classes={classes}
              subjects={subjects}
              staff={staff}
              onRefresh={refreshWorkspace}
            />
          )}

          {activeTab === 'control' && ['control_room', 'dr_dalia'].includes(user.roleCode) && (
            <ControlRoomModule
              user={user}
              students={students}
              sections={sections}
              staff={staff}
              subjects={subjects}
              academicStages={academicStages}
              onRefreshParent={refreshWorkspace}
            />
          )}

          {activeTab === 'supermarket' && user.roleCode === 'supermarket_staff' && (
            <SupermarketModule students={students} staff={staff} />
          )}

          {activeTab === 'students' && (
            <StudentsDirectoryView
              user={user}
              students={students}
              sections={sections}
              classes={classes}
              parents={parents}
              onRefresh={refreshWorkspace}
            />
          )}

          {activeTab === 'parent_results' &&
            (user.roleCode === 'parent' || user.roleCode === 'student') && <ParentResultsView />}

          {activeTab === 'visitors' && <VisitorsLogView sections={sections} />}

          {activeTab === 'admin' && (
            <AdminAndAuditView
              user={user}
              appMode={authStatus.appMode}
              supabaseConnected={authStatus.supabaseConnected}
              sections={sections}
              academicStages={academicStages}
              classes={classes}
              staff={staff}
              students={students}
              onRefresh={refreshWorkspace}
            />
          )}
        </main>
      </div>
    </div>
  );
}
