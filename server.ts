import 'dotenv/config';
import express, { type Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { z } from 'zod';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  type AuthedRequest,
  extractBearerToken,
  hashPassword,
  requireRole,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/auth';
import {
  appendAuditLog,
  clearStagingDataForProduction,
  isSupabaseConnected,
  loadDb,
  ROLE_LABELS,
  saveDb,
} from './server/store';
import type {
  AuthUser,
  DashboardStats,
  DisciplinaryCaseRecord,
  DisciplinaryStatus,
  PermissionRecord,
  PermissionStatus,
  RoleCode,
  SectionExecutiveSummary,
} from './src/types';

function uid(): string {
  return crypto.randomUUID();
}

const SECTION_DIRECTOR_ROLES: RoleCode[] = ['american_director', 'private_director'];
const SECTION_SCOPED_STAFF_ROLES: RoleCode[] = [
  'american_director',
  'private_director',
  'subject_supervisor',
  'student_supervisor',
  'specialist',
];

function isSectionDirector(user: AuthUser): boolean {
  return SECTION_DIRECTOR_ROLES.includes(user.roleCode);
}

function getUserSectionScopeId(db: ReturnType<typeof loadDb>, user: AuthUser): string | null {
  if (user.roleCode === 'american_director') {
    return db.sections.find((s) => s.code === 'american')?.id || user.sectionId || null;
  }
  if (user.roleCode === 'private_director') {
    return db.sections.find((s) => s.code === 'private')?.id || user.sectionId || null;
  }
  if (SECTION_SCOPED_STAFF_ROLES.includes(user.roleCode) && user.sectionId) {
    return user.sectionId;
  }
  return null;
}

function getAllowedStudentIdsForUser(db: ReturnType<typeof loadDb>, user: AuthUser): Set<string> | null {
  if (user.roleCode === 'parent') {
    const parent = db.parents.find(
      (p) => p.id === user.parentId || p.username.toLowerCase() === user.username.toLowerCase()
    );
    return new Set(parent?.student_ids || []);
  }
  if (user.roleCode === 'student') {
    return new Set(user.studentId ? [user.studentId] : []);
  }
  if (user.roleCode === 'teacher') {
    const classSet = new Set(user.assignedClassIds || []);
    return new Set(db.students.filter((s) => classSet.has(s.class_id)).map((s) => s.id));
  }
  const secScope = getUserSectionScopeId(db, user);
  if (secScope) {
    return new Set(db.students.filter((s) => s.section_id === secScope).map((s) => s.id));
  }
  return null;
}

function sanitizeCaseForRole(c: DisciplinaryCaseRecord, user: AuthUser): DisciplinaryCaseRecord {
  const canViewConfidential =
    user.roleCode === 'dr_dalia' ||
    user.roleCode === 'specialist' ||
    user.roleCode === 'student_supervisor' ||
    (isSectionDirector(user) && c.section_id === user.sectionId);

  if (canViewConfidential) {
    return c;
  }
  return {
    ...c,
    confidential_specialist_notes: undefined,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Attach authenticated user if valid Bearer token or session cookie is present
  app.use((req: AuthedRequest, _res, next) => {
    const token = extractBearerToken(req);
    if (token) {
      const userId = verifySessionToken(token);
      if (userId) {
        const db = loadDb();
        const cred = db.credentials.find((c) => c.userId === userId);
        if (cred) {
          req.user = cred.user;
        }
      }
    }
    next();
  });

  // CSRF / Origin check for cookie-authenticated state-changing requests
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const hasBearer = req.headers.authorization?.startsWith('Bearer ');
      const hasCookie = req.headers.cookie?.includes('ghe_session=');
      if (hasCookie && !hasBearer) {
        const xrw = req.headers['x-requested-with'];
        const origin = req.headers.origin;
        const host = req.headers['x-forwarded-host'] || req.headers.host;
        const originHost = origin
          ? (() => {
              try {
                return new URL(origin).host;
              } catch {
                return '';
              }
            })()
          : '';
        if (!xrw && (!originHost || originHost !== host)) {
          res.status(403).json({ error: 'طلب غير مصرح به' });
          return;
        }
      }
    }
    next();
  });

  function setSessionCookie(res: Response, token: string) {
    res.setHeader(
      'Set-Cookie',
      `ghe_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=43200`
    );
  }

  // ---------------- AUTH ROUTES ----------------
  app.get('/api/auth/status', (_req, res) => {
    const db = loadDb();
    res.json({
      initialized: db.authInitialized,
      appMode: db.appMode,
      supabaseConnected: isSupabaseConnected(),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const db = loadDb();
    const schema = z.object({
      username: z.string().min(2),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور' });
      return;
    }
    const lookupUsername = parsed.data.username.trim().toLowerCase();
    const cred = db.credentials.find((c) => c.username === lookupUsername);
    if (!cred) {
      res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
      return;
    }

    if (!db.authInitialized) {
      if (parsed.data.password.length < 6) {
        res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
        return;
      }
      const hash = hashPassword(parsed.data.password);
      db.credentials.forEach((c) => {
        c.passwordHash = hash;
      });
      db.authInitialized = true;
      appendAuditLog(
        db,
        cred.user,
        'auth',
        'initial_login',
        'system',
        cred.userId,
        'تفعيل كلمة المرور وتسجيل الدخول'
      );
      saveDb(db);
    } else if (!cred.passwordHash || !verifyPassword(parsed.data.password, cred.passwordHash)) {
      res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
      return;
    }

    const token = signSessionToken(cred.userId);
    setSessionCookie(res, token);
    res.json({ token, user: cred.user });
  });

  app.post(
    '/api/admin/set-password',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        username: z.string().min(2),
        password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات غير صالحة' });
        return;
      }
      const db = loadDb();
      const cred = db.credentials.find(
        (c) => c.username === parsed.data.username.trim().toLowerCase()
      );
      if (!cred) {
        res.status(404).json({ error: 'الحساب غير موجود' });
        return;
      }
      const user = req.user!;
      if (isSectionDirector(user)) {
        if (cred.user.roleCode === 'dr_dalia' || (cred.user.sectionId && cred.user.sectionId !== user.sectionId)) {
          res.status(403).json({ error: 'لا يمكنك تعديل كلمة مرور حساب خارج قسمك' });
          return;
        }
      }
      cred.passwordHash = hashPassword(parsed.data.password);
      appendAuditLog(
        db,
        user,
        'admin',
        'set_password',
        'credential',
        cred.userId,
        `تحديث كلمة مرور الحساب: ${cred.user.username}`
      );
      saveDb(db);
      res.json({ ok: true });
    }
  );

  app.post('/api/auth/logout', (_req, res) => {
    res.setHeader(
      'Set-Cookie',
      'ghe_session=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
    );
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'غير مصرح' });
      return;
    }
    res.json({ user: req.user });
  });

  // Require authentication for all routes below
  app.use('/api', (req: AuthedRequest, res, next) => {
    if (req.path.startsWith('/auth/')) {
      next();
      return;
    }
    if (!req.user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة' });
      return;
    }
    next();
  });

  // ---------------- META & DIRECTORY ----------------
  app.get('/api/meta', (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.user!;
    const secScope = getUserSectionScopeId(db, user);
    const allowedStudentIds = getAllowedStudentIdsForUser(db, user);

    const students = allowedStudentIds
      ? db.students.filter((s) => allowedStudentIds.has(s.id))
      : db.students;

    const sections = secScope ? db.sections.filter((s) => s.id === secScope) : db.sections;
    const academicStages = secScope
      ? db.academicStages.filter((st) => st.section_id === secScope)
      : db.academicStages;
    const grades = secScope ? db.grades.filter((g) => g.section_id === secScope) : db.grades;
    const classes = secScope ? db.classes.filter((c) => c.section_id === secScope) : db.classes;
    const subjects = secScope ? db.subjects.filter((sb) => sb.section_id === secScope) : db.subjects;
    const staffList = secScope
      ? db.staff.filter((s) => !s.section_id || s.section_id === secScope)
      : db.staff;

    res.json({
      sections,
      departments: db.departments,
      academicStages,
      grades,
      classes,
      subjects,
      students,
      staff: staffList.map((s) => ({
        id: s.id,
        full_name: s.full_name,
        username: s.username,
        role_code: s.role_code,
        role_name_ar: s.role_name_ar,
        section_id: s.section_id,
        section_name_ar: s.section_name_ar,
        department_name_ar: s.department_name_ar,
        is_specialist: s.is_specialist,
        employee_code: s.employee_code,
        email: s.email,
        phone: s.phone,
        assigned_class_ids: s.assigned_class_ids,
        assigned_stage_ids: s.assigned_stage_ids || [],
        permission_scopes: s.permission_scopes || [],
        performance_score: s.performance_score,
        is_active: s.is_active,
      })),
      parents:
        user.roleCode === 'dr_dalia' ||
        isSectionDirector(user) ||
        user.roleCode === 'reception' ||
        user.roleCode === 'specialist'
          ? db.parents.filter((p) => {
              if (!secScope) return true;
              return p.student_ids.some((sid) => db.students.find((s) => s.id === sid)?.section_id === secScope);
            })
          : [],
      disciplinaryActions: db.disciplinaryActions,
      appMode: db.appMode,
      supabaseConnected: isSupabaseConnected(),
    });
  });

  // ---------------- ACADEMIC STRUCTURE (STAGES, GRADES, CLASSES) ----------------
  app.post(
    '/api/academic/stages',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        section_id: z.string().min(1),
        code: z.string().min(2),
        name_ar: z.string().min(2),
        name_en: z.string().min(2),
        sort_order: z.number().int().positive().default(1),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات المرحلة الدراسية غير مكتملة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      if (isSectionDirector(user) && parsed.data.section_id !== getUserSectionScopeId(db, user)) {
        res.status(403).json({ error: 'لا يمكنك إضافة مرحلة خارج قسمك' });
        return;
      }
      const stage = {
        id: uid(),
        section_id: parsed.data.section_id,
        code: parsed.data.code.trim().toUpperCase(),
        name_ar: parsed.data.name_ar.trim(),
        name_en: parsed.data.name_en.trim(),
        sort_order: parsed.data.sort_order,
        is_archived: false,
      };
      db.academicStages.push(stage);
      appendAuditLog(db, user, 'academic', 'create_stage', 'academic_stage', stage.id, `إضافة مرحلة: ${stage.name_en}`);
      saveDb(db);
      res.status(201).json({ stage });
    }
  );

  app.patch(
    '/api/academic/stages/:id',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        name_ar: z.string().min(2).optional(),
        name_en: z.string().min(2).optional(),
        is_archived: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات التحديث غير صالحة' });
        return;
      }
      const db = loadDb();
      const stage = db.academicStages.find((s) => s.id === req.params.id);
      if (!stage) {
        res.status(404).json({ error: 'المرحلة غير موجودة' });
        return;
      }
      const user = req.user!;
      if (isSectionDirector(user) && stage.section_id !== getUserSectionScopeId(db, user)) {
        res.status(403).json({ error: 'لا يمكنك تعديل مرحلة خارج قسمك' });
        return;
      }
      Object.assign(stage, parsed.data);
      appendAuditLog(db, user, 'academic', 'update_stage', 'academic_stage', stage.id, `تعديل مرحلة: ${stage.name_en}`);
      saveDb(db);
      res.json({ stage });
    }
  );

  app.post(
    '/api/academic/grades',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        section_id: z.string().min(1),
        stage_id: z.string().min(1),
        name_ar: z.string().min(2),
        name_en: z.string().min(2),
        sort_order: z.number().int().positive().default(1),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الصف الدراسي غير مكتملة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const stage = db.academicStages.find((st) => st.id === parsed.data.stage_id);
      if (!stage || stage.section_id !== parsed.data.section_id) {
        res.status(400).json({ error: 'المرحلة لا تتبع القسم المحدد' });
        return;
      }
      if (isSectionDirector(user) && parsed.data.section_id !== getUserSectionScopeId(db, user)) {
        res.status(403).json({ error: 'لا يمكنك إضافة صف خارج قسمك' });
        return;
      }
      const grade = {
        id: uid(),
        section_id: parsed.data.section_id,
        stage_id: parsed.data.stage_id,
        name_ar: parsed.data.name_ar.trim(),
        name_en: parsed.data.name_en.trim(),
        sort_order: parsed.data.sort_order,
        is_archived: false,
      };
      db.grades.push(grade);
      appendAuditLog(db, user, 'academic', 'create_grade', 'grade', grade.id, `إضافة صف: ${grade.name_en}`);
      saveDb(db);
      res.status(201).json({ grade });
    }
  );

  app.post(
    '/api/academic/classes',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        section_id: z.string().min(1),
        stage_id: z.string().min(1),
        grade_id: z.string().optional(),
        class_name: z.string().min(2),
        academic_year: z.string().default('2026-2027'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الفصل غير مكتملة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      if (isSectionDirector(user) && parsed.data.section_id !== getUserSectionScopeId(db, user)) {
        res.status(403).json({ error: 'لا يمكنك إنشاء فصل خارج قسمك' });
        return;
      }
      const stage = db.academicStages.find((st) => st.id === parsed.data.stage_id && st.section_id === parsed.data.section_id);
      if (!stage) {
        res.status(400).json({ error: 'المرحلة المختارة غير تابعة للقسم' });
        return;
      }
      const grade = parsed.data.grade_id
        ? db.grades.find((g) => g.id === parsed.data.grade_id && g.stage_id === stage.id)
        : undefined;
      const cls = {
        id: uid(),
        section_id: parsed.data.section_id,
        stage_id: stage.id,
        grade_id: grade?.id,
        grade_level: grade?.name_en || stage.name_en,
        class_name: parsed.data.class_name.trim(),
        academic_year: parsed.data.academic_year.trim(),
        is_archived: false,
      };
      db.classes.push(cls);
      appendAuditLog(db, user, 'academic', 'create_class', 'class', cls.id, `إنشاء فصل: ${cls.class_name} (${cls.grade_level})`);
      saveDb(db);
      res.status(201).json({ classItem: cls });
    }
  );

  app.patch(
    '/api/academic/classes/:id',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        class_name: z.string().min(2).optional(),
        is_archived: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات التعديل غير صالحة' });
        return;
      }
      const db = loadDb();
      const cls = db.classes.find((c) => c.id === req.params.id);
      if (!cls) {
        res.status(404).json({ error: 'الفصل غير موجود' });
        return;
      }
      const user = req.user!;
      if (isSectionDirector(user) && cls.section_id !== getUserSectionScopeId(db, user)) {
        res.status(403).json({ error: 'لا يمكنك تعديل فصل خارج قسمك' });
        return;
      }
      Object.assign(cls, parsed.data);
      appendAuditLog(
        db,
        user,
        'academic',
        cls.is_archived ? 'archive_class' : 'update_class',
        'class',
        cls.id,
        `${cls.is_archived ? 'أرشفة' : 'تحديث'} الفصل ${cls.class_name} مع الحفاظ على سجلات الطلاب`
      );
      saveDb(db);
      res.json({ classItem: cls });
    }
  );

  // ---------------- DYNAMIC SUBJECTS MANAGEMENT ----------------
  app.get('/api/subjects', (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.user!;
    const secScope = getUserSectionScopeId(db, user);
    let list = secScope ? db.subjects.filter((s) => s.section_id === secScope) : db.subjects;
    const { section_id, stage_id, grade_id, include_archived } = req.query;
    if (section_id && typeof section_id === 'string') list = list.filter((s) => s.section_id === section_id);
    if (stage_id && typeof stage_id === 'string') list = list.filter((s) => !s.stage_id || s.stage_id === stage_id);
    if (grade_id && typeof grade_id === 'string') list = list.filter((s) => !s.grade_id || s.grade_id === grade_id);
    if (include_archived !== 'true') list = list.filter((s) => s.status === 'active');
    res.json({ subjects: list });
  });

  app.post(
    '/api/subjects',
    requireRole(['dr_dalia', 'american_director', 'private_director', 'subject_supervisor']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        code: z.string().min(2),
        name_ar: z.string().min(2),
        name_en: z.string().min(2),
        section_id: z.string().min(1),
        stage_id: z.string().optional(),
        grade_id: z.string().optional(),
        class_id: z.string().optional(),
        teacher_staff_id: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات المادة الدراسية غير مكتملة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const secScope = getUserSectionScopeId(db, user);
      if (secScope && parsed.data.section_id !== secScope) {
        res.status(403).json({ error: 'لا يمكنك إضافة مادة لقسم آخر' });
        return;
      }
      const sec = db.sections.find((s) => s.id === parsed.data.section_id);
      if (!sec) {
        res.status(404).json({ error: 'القسم غير موجود' });
        return;
      }
      const stage = parsed.data.stage_id ? db.academicStages.find((st) => st.id === parsed.data.stage_id) : undefined;
      const grade = parsed.data.grade_id ? db.grades.find((g) => g.id === parsed.data.grade_id) : undefined;
      const cls = parsed.data.class_id ? db.classes.find((c) => c.id === parsed.data.class_id) : undefined;
      const teacher = parsed.data.teacher_staff_id
        ? db.staff.find((t) => t.id === parsed.data.teacher_staff_id)
        : undefined;

      const subject = {
        id: uid(),
        code: parsed.data.code.trim().toUpperCase(),
        name_ar: parsed.data.name_ar.trim(),
        name_en: parsed.data.name_en.trim(),
        section_id: sec.id,
        section_name_ar: sec.name_ar,
        stage_id: stage?.id,
        stage_name_en: stage?.name_en,
        grade_id: grade?.id,
        grade_name_ar: grade?.name_ar,
        class_id: cls?.id,
        class_name: cls?.class_name,
        teacher_staff_id: teacher?.id,
        teacher_name: teacher?.full_name,
        status: 'active' as const,
        created_at: new Date().toISOString(),
      };
      db.subjects.unshift(subject);
      appendAuditLog(db, user, 'subjects', 'create', 'subject', subject.id, `إضافة مادة: ${subject.name_ar} (${sec.name_en})`);
      saveDb(db);
      res.status(201).json({ subject });
    }
  );

  app.patch(
    '/api/subjects/:id',
    requireRole(['dr_dalia', 'american_director', 'private_director', 'subject_supervisor']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        name_ar: z.string().min(2).optional(),
        name_en: z.string().min(2).optional(),
        stage_id: z.string().optional(),
        grade_id: z.string().optional(),
        class_id: z.string().optional(),
        teacher_staff_id: z.string().optional(),
        status: z.enum(['active', 'archived']).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات تعديل المادة غير صالحة' });
        return;
      }
      const db = loadDb();
      const subj = db.subjects.find((s) => s.id === req.params.id);
      if (!subj) {
        res.status(404).json({ error: 'المادة غير موجودة' });
        return;
      }
      const user = req.user!;
      const secScope = getUserSectionScopeId(db, user);
      if (secScope && subj.section_id !== secScope) {
        res.status(403).json({ error: 'لا يمكنك تعديل مادة خارج قسمك' });
        return;
      }
      if (parsed.data.name_ar !== undefined) subj.name_ar = parsed.data.name_ar.trim();
      if (parsed.data.name_en !== undefined) subj.name_en = parsed.data.name_en.trim();
      if (parsed.data.status !== undefined) subj.status = parsed.data.status;
      if (parsed.data.stage_id !== undefined) {
        const st = db.academicStages.find((x) => x.id === parsed.data.stage_id);
        subj.stage_id = st?.id;
        subj.stage_name_en = st?.name_en;
      }
      if (parsed.data.grade_id !== undefined) {
        const gr = db.grades.find((x) => x.id === parsed.data.grade_id);
        subj.grade_id = gr?.id;
        subj.grade_name_ar = gr?.name_ar;
      }
      if (parsed.data.class_id !== undefined) {
        const cl = db.classes.find((x) => x.id === parsed.data.class_id);
        subj.class_id = cl?.id;
        subj.class_name = cl?.class_name;
      }
      if (parsed.data.teacher_staff_id !== undefined) {
        const t = db.staff.find((x) => x.id === parsed.data.teacher_staff_id);
        subj.teacher_staff_id = t?.id;
        subj.teacher_name = t?.full_name;
      }
      appendAuditLog(db, user, 'subjects', 'update', 'subject', subj.id, `تحديث المادة: ${subj.name_ar}`);
      saveDb(db);
      res.json({ subject: subj });
    }
  );

  app.delete(
    '/api/subjects/:id',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const subj = db.subjects.find((s) => s.id === req.params.id);
      if (!subj) {
        res.status(404).json({ error: 'المادة غير موجودة' });
        return;
      }
      const user = req.user!;
      const secScope = getUserSectionScopeId(db, user);
      if (secScope && subj.section_id !== secScope) {
        res.status(403).json({ error: 'لا يمكنك حذف/أرشفة مادة خارج قسمك' });
        return;
      }
      const hasLinkedRecords =
        db.exams.some((e) => e.subject_id === subj.id || e.subject_name === subj.name_en) ||
        db.academicGrades.some((g) => g.subject_id === subj.id);

      if (hasLinkedRecords) {
        subj.status = 'archived';
        appendAuditLog(
          db,
          user,
          'subjects',
          'archive',
          'subject',
          subj.id,
          `أرشفة المادة ${subj.name_ar} لارتباطها بدرجات أو امتحانات سابقة`
        );
      } else {
        db.subjects = db.subjects.filter((s) => s.id !== subj.id);
        appendAuditLog(db, user, 'subjects', 'delete', 'subject', subj.id, `حذف المادة: ${subj.name_ar}`);
      }
      saveDb(db);
      res.json({ ok: true, archived: hasLinkedRecords });
    }
  );

  // ---------------- STUDENTS, STAFF & PARENTS ----------------
  app.post(
    '/api/students',
    requireRole(['dr_dalia', 'american_director', 'private_director', 'reception']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        full_name: z.string().min(3),
        student_code: z.string().min(2),
        class_id: z.string().min(1),
        parent_id: z.string().optional(),
        username: z
          .string()
          .regex(/^[a-zA-Z0-9._-]+$/, 'اسم المستخدم يجب أن يكون بحروف إنجليزية فقط')
          .optional(),
        password: z.string().min(6).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الطالب غير مكتملة' });
        return;
      }
      const db = loadDb();
      const cls = db.classes.find((c) => c.id === parsed.data.class_id);
      if (!cls) {
        res.status(404).json({ error: 'الفصل غير موجود' });
        return;
      }
      const user = req.user!;
      if (isSectionDirector(user) && cls.section_id !== getUserSectionScopeId(db, user)) {
        res.status(403).json({ error: 'لا يمكنك إضافة طالب خارج قسمك' });
        return;
      }
      const rawUsername = parsed.data.username?.trim();
      if (rawUsername && db.credentials.some((c) => c.username === rawUsername.toLowerCase())) {
        res.status(409).json({ error: 'اسم المستخدم مسجل بالفعل' });
        return;
      }

      const sec = db.sections.find((s) => s.id === cls.section_id)!;
      const newStudentId = uid();
      const newStudent = {
        id: newStudentId,
        student_code: parsed.data.student_code.trim(),
        full_name: parsed.data.full_name.trim(),
        username: rawUsername,
        section_id: sec.id,
        section_code: sec.code,
        section_name_ar: sec.name_ar,
        stage_id: cls.stage_id,
        grade_id: cls.grade_id,
        class_id: cls.id,
        class_name: cls.class_name,
        grade_level: cls.grade_level,
        is_active: true,
      };
      db.students.push(newStudent);

      if (rawUsername && parsed.data.password) {
        db.credentials.push({
          userId: newStudentId,
          username: rawUsername.toLowerCase(),
          passwordHash: hashPassword(parsed.data.password),
          user: {
            id: newStudentId,
            username: rawUsername,
            fullName: newStudent.full_name,
            roleCode: 'student',
            roleNameAr: ROLE_LABELS.student,
            sectionId: sec.id,
            sectionCode: sec.code,
            sectionNameAr: sec.name_ar,
            studentId: newStudentId,
          },
        });
      }

      if (parsed.data.parent_id) {
        const parent = db.parents.find((p) => p.id === parsed.data.parent_id);
        if (parent && !parent.student_ids.includes(newStudent.id)) {
          parent.student_ids.push(newStudent.id);
        }
      }
      appendAuditLog(
        db,
        user,
        'students',
        'create',
        'student',
        newStudent.id,
        `إضافة الطالب ${newStudent.full_name} (${newStudent.class_name})`
      );
      saveDb(db);
      res.status(201).json({ student: newStudent });
    }
  );

  app.post(
    '/api/staff',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        full_name: z.string().min(2),
        username: z.string().min(2).regex(/^[a-zA-Z0-9._-]+$/, 'اسم المستخدم يجب أن يكون بحروف إنجليزية فقط'),
        phone: z.string().optional(),
        role_code: z.enum([
          'dr_dalia',
          'american_director',
          'private_director',
          'specialist',
          'teacher',
          'subject_supervisor',
          'student_supervisor',
          'reception',
          'control_room',
          'supermarket_staff',
        ]),
        section_id: z.string().optional(),
        department_name_ar: z.string().optional(),
        is_specialist: z.boolean().optional(),
        assigned_class_ids: z.array(z.string()).optional(),
        assigned_stage_ids: z.array(z.string()).optional(),
        password: z.string().min(6),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ||
            'يرجى استيفاء جميع بيانات الموظف واسم المستخدم الإنجليزي وكلمة المرور',
        });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const targetRole = parsed.data.role_code as RoleCode;

      // Section directors can ONLY create staff inside their own section and cannot create executive/director/school-wide accounts
      let targetSectionId = parsed.data.section_id;
      if (isSectionDirector(user)) {
        if (['dr_dalia', 'american_director', 'private_director', 'control_room', 'supermarket_staff'].includes(targetRole)) {
          res.status(403).json({ error: 'صلاحية مديرة القسم تقتصر على إنشاء حسابات طاقم القسم فقط' });
          return;
        }
        targetSectionId = getUserSectionScopeId(db, user) || undefined;
      }

      if (targetRole === 'american_director') {
        targetSectionId = db.sections.find((s) => s.code === 'american')?.id;
      } else if (targetRole === 'private_director') {
        targetSectionId = db.sections.find((s) => s.code === 'private')?.id;
      }

      const rawUsername = parsed.data.username.trim();
      const lookupUsername = rawUsername.toLowerCase();
      if (db.credentials.some((c) => c.username === lookupUsername)) {
        res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل' });
        return;
      }
      const sec = targetSectionId ? db.sections.find((s) => s.id === targetSectionId) : undefined;
      const newStaffId = uid();
      const isSpec = Boolean(parsed.data.is_specialist) || targetRole === 'specialist';
      const staffObj = {
        id: newStaffId,
        employee_code: `GHE-${String(db.staff.length + 1).padStart(3, '0')}`,
        full_name: parsed.data.full_name.trim(),
        username: rawUsername,
        phone: parsed.data.phone,
        role_code: targetRole,
        role_name_ar: ROLE_LABELS[targetRole],
        section_id: sec?.id,
        section_name_ar: sec?.name_ar,
        department_name_ar: parsed.data.department_name_ar?.trim() || sec?.name_ar || 'الإدارة العامة',
        is_specialist: isSpec,
        assigned_class_ids: parsed.data.assigned_class_ids || [],
        assigned_stage_ids: parsed.data.assigned_stage_ids || [],
        performance_score: 95,
        is_active: true,
      };
      db.staff.push(staffObj);
      db.credentials.push({
        userId: newStaffId,
        username: lookupUsername,
        passwordHash: hashPassword(parsed.data.password),
        user: {
          id: newStaffId,
          username: rawUsername,
          fullName: staffObj.full_name,
          roleCode: staffObj.role_code,
          roleNameAr: staffObj.role_name_ar,
          sectionId: sec?.id,
          sectionCode: sec?.code,
          sectionNameAr: sec?.name_ar,
          departmentNameAr: staffObj.department_name_ar,
          isSpecialist: staffObj.is_specialist,
          assignedClassIds: staffObj.assigned_class_ids,
          assignedStageIds: staffObj.assigned_stage_ids,
          staffId: newStaffId,
        },
      });
      appendAuditLog(
        db,
        user,
        'admin',
        'create_staff',
        'staff',
        newStaffId,
        `إضافة حساب موظف: ${staffObj.full_name} (${staffObj.username}) — ${staffObj.role_name_ar}`
      );
      saveDb(db);
      res.status(201).json({ staff: staffObj });
    }
  );

  app.post(
    '/api/parents',
    requireRole(['dr_dalia', 'american_director', 'private_director', 'reception']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        full_name: z.string().min(2),
        username: z.string().min(2).regex(/^[a-zA-Z0-9._-]+$/, 'اسم المستخدم يجب أن يكون بحروف إنجليزية فقط'),
        phone: z.string().min(6),
        student_ids: z.array(z.string()).min(1),
        password: z.string().min(6),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ||
            'يرجى إدخال بيانات ولي الأمر واسم المستخدم الإنجليزي وربطه بطالب واحد على الأقل',
        });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      if (isSectionDirector(user)) {
        const mySec = getUserSectionScopeId(db, user);
        const invalidStudent = parsed.data.student_ids.some(
          (sid) => db.students.find((s) => s.id === sid)?.section_id !== mySec
        );
        if (invalidStudent) {
          res.status(403).json({ error: 'لا يمكنك ربط ولي الأمر بطالب خارج قسمك' });
          return;
        }
      }
      const rawUsername = parsed.data.username.trim();
      const lookupUsername = rawUsername.toLowerCase();
      if (db.credentials.some((c) => c.username === lookupUsername)) {
        res.status(409).json({ error: 'اسم المستخدم مسجل مسبقًا' });
        return;
      }
      const parentId = uid();
      const parentObj = {
        id: parentId,
        full_name: parsed.data.full_name.trim(),
        username: rawUsername,
        phone: parsed.data.phone.trim(),
        student_ids: parsed.data.student_ids,
        is_active: true,
      };
      db.parents.push(parentObj);
      db.credentials.push({
        userId: parentId,
        username: lookupUsername,
        passwordHash: hashPassword(parsed.data.password),
        user: {
          id: parentId,
          username: rawUsername,
          fullName: parentObj.full_name,
          roleCode: 'parent',
          roleNameAr: ROLE_LABELS.parent,
          parentId,
        },
      });
      appendAuditLog(db, user, 'admin', 'create_parent', 'parent', parentId, `إنشاء حساب ولي أمر: ${parentObj.full_name}`);
      saveDb(db);
      res.status(201).json({ parent: parentObj });
    }
  );

  // ---------------- SPECIALISTS MODULE (STRICT PRIVACY + AUDIT LOGGING) ----------------
  app.get(
    '/api/specialists/cases',
    requireRole(['specialist']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const user = req.user!;
      const staffId = user.staffId || user.id;
      const myCases = db.specialistCases.filter(
        (c) => c.specialist_staff_id === staffId || c.delegated_staff_ids.includes(staffId)
      );
      appendAuditLog(
        db,
        user,
        'specialist',
        'view_sensitive_cases',
        'specialist_case',
        staffId,
        `استعراض ملفات المتابعة السرية المسندة للأخصائي (${myCases.length} حالة)`
      );
      saveDb(db);
      res.json({ cases: myCases });
    }
  );

  app.post(
    '/api/specialists/cases',
    requireRole(['specialist', 'american_director', 'private_director', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        student_id: z.string().min(1),
        specialist_staff_id: z.string().optional(),
        referral_source: z.string().min(2),
        case_title: z.string().min(3),
        confidential_notes: z.string().optional(),
        support_plan: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات ملف المتابعة غير مكتملة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const student = db.students.find((s) => s.id === parsed.data.student_id);
      if (!student) {
        res.status(404).json({ error: 'الطالب غير موجود' });
        return;
      }
      const secScope = getUserSectionScopeId(db, user);
      if (secScope && student.section_id !== secScope) {
        res.status(403).json({ error: 'الطالب لا يتبع قسمك' });
        return;
      }
      const targetSpecialistId =
        user.roleCode === 'specialist'
          ? user.staffId || user.id
          : parsed.data.specialist_staff_id ||
            db.staff.find((s) => s.role_code === 'specialist' && (!s.section_id || s.section_id === student.section_id))?.id ||
            user.id;
      const specialistObj = db.staff.find((s) => s.id === targetSpecialistId);

      const nowIso = new Date().toISOString();
      const caseRecord = {
        id: uid(),
        case_code: `SPC-2026-${String(db.specialistCases.length + 1).padStart(3, '0')}`,
        student_id: student.id,
        student_name: student.full_name,
        student_code: student.student_code,
        section_id: student.section_id,
        section_name_ar: student.section_name_ar || '',
        class_name: student.class_name || student.grade_level,
        specialist_staff_id: targetSpecialistId,
        specialist_name: specialistObj?.full_name || user.fullName,
        delegated_staff_ids: [],
        referral_source: parsed.data.referral_source.trim(),
        case_title: parsed.data.case_title.trim(),
        progress_status: 'active' as const,
        confidential_notes:
          user.roleCode === 'specialist' ? parsed.data.confidential_notes?.trim() || '' : '',
        support_plan: parsed.data.support_plan?.trim() || '',
        sessions: [],
        parent_appointments: [],
        created_at: nowIso,
        updated_at: nowIso,
      };
      db.specialistCases.unshift(caseRecord);
      appendAuditLog(
        db,
        user,
        'specialist',
        'create_case',
        'specialist_case',
        caseRecord.id,
        `إنشاء/إحالة ملف متابعة رقم ${caseRecord.case_code} للطالب ${student.full_name}`
      );
      saveDb(db);
      res.status(201).json({ caseRecord });
    }
  );

  app.patch(
    '/api/specialists/cases/:id',
    requireRole(['specialist']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        progress_status: z.enum(['active', 'monitoring', 'resolved', 'closed']).optional(),
        confidential_notes: z.string().optional(),
        support_plan: z.string().optional(),
        delegated_staff_ids: z.array(z.string()).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات التحديث غير صالحة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const staffId = user.staffId || user.id;
      const c = db.specialistCases.find((x) => x.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'ملف الحالة غير موجود' });
        return;
      }
      if (c.specialist_staff_id !== staffId && !c.delegated_staff_ids.includes(staffId)) {
        res.status(403).json({ error: 'غير مصرح لك بالوصول إلى ملف حالة غير مسندة إليك' });
        return;
      }
      if (parsed.data.progress_status) c.progress_status = parsed.data.progress_status;
      if (parsed.data.confidential_notes !== undefined) c.confidential_notes = parsed.data.confidential_notes;
      if (parsed.data.support_plan !== undefined) c.support_plan = parsed.data.support_plan;
      if (parsed.data.delegated_staff_ids && c.specialist_staff_id === staffId) {
        c.delegated_staff_ids = parsed.data.delegated_staff_ids;
      }
      c.updated_at = new Date().toISOString();
      appendAuditLog(
        db,
        user,
        'specialist',
        'update_sensitive_case',
        'specialist_case',
        c.id,
        `تعديل ملف المتابعة السري ${c.case_code}`
      );
      saveDb(db);
      res.json({ caseRecord: c });
    }
  );

  app.post(
    '/api/specialists/cases/:id/sessions',
    requireRole(['specialist']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        session_date: z.string().min(4),
        session_type: z.enum(['individual', 'observation', 'parent_meeting', 'follow_up']),
        summary_note: z.string().min(3),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الجلسة غير مكتملة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const staffId = user.staffId || user.id;
      const c = db.specialistCases.find((x) => x.id === req.params.id);
      if (!c || (c.specialist_staff_id !== staffId && !c.delegated_staff_ids.includes(staffId))) {
        res.status(403).json({ error: 'غير مصرح بالوصول إلى هذه الحالة' });
        return;
      }
      c.sessions.unshift({
        id: uid(),
        session_date: parsed.data.session_date,
        session_type: parsed.data.session_type,
        summary_note: parsed.data.summary_note.trim(),
        recorded_by_name: user.fullName,
        created_at: new Date().toISOString(),
      });
      c.updated_at = new Date().toISOString();
      appendAuditLog(db, user, 'specialist', 'add_session', 'specialist_case', c.id, `إضافة جلسة متابعة سرية للملف ${c.case_code}`);
      saveDb(db);
      res.json({ caseRecord: c });
    }
  );

  app.post(
    '/api/specialists/cases/:id/appointments',
    requireRole(['specialist']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        appointment_date: z.string().min(4),
        appointment_time: z.string().min(3),
        parent_name: z.string().min(2),
        purpose: z.string().min(3),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الموعد غير مكتملة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const staffId = user.staffId || user.id;
      const c = db.specialistCases.find((x) => x.id === req.params.id);
      if (!c || (c.specialist_staff_id !== staffId && !c.delegated_staff_ids.includes(staffId))) {
        res.status(403).json({ error: 'غير مصرح بالوصول إلى هذه الحالة' });
        return;
      }
      c.parent_appointments.unshift({
        id: uid(),
        appointment_date: parsed.data.appointment_date,
        appointment_time: parsed.data.appointment_time,
        parent_name: parsed.data.parent_name.trim(),
        purpose: parsed.data.purpose.trim(),
        status: 'scheduled',
      });
      c.updated_at = new Date().toISOString();
      appendAuditLog(db, user, 'specialist', 'schedule_parent_meeting', 'specialist_case', c.id, `جدولة مقابلة ولي أمر للحالة ${c.case_code}`);
      saveDb(db);
      res.json({ caseRecord: c });
    }
  );

  app.post(
    '/api/specialists/cases/:id/share-summary',
    requireRole(['specialist']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        non_sensitive_summary: z.string().min(5),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'يرجى كتابة الملخص الإداري غير الحساس' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const staffId = user.staffId || user.id;
      const c = db.specialistCases.find((x) => x.id === req.params.id);
      if (!c || (c.specialist_staff_id !== staffId && !c.delegated_staff_ids.includes(staffId))) {
        res.status(403).json({ error: 'غير مصرح بالوصول إلى هذه الحالة' });
        return;
      }
      c.non_sensitive_summary = parsed.data.non_sensitive_summary.trim();
      c.shared_with_director_at = new Date().toISOString();
      c.updated_at = c.shared_with_director_at;
      appendAuditLog(
        db,
        user,
        'specialist',
        'share_admin_summary',
        'specialist_case',
        c.id,
        `إرسال ملخص إداري غير حساس لمديرة القسم للحالة ${c.case_code}`
      );
      saveDb(db);
      res.json({ caseRecord: c });
    }
  );

  // ---------------- DASHBOARD ----------------
  app.get('/api/dashboard', (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.user!;
    const secScope = getUserSectionScopeId(db, user);
    const allowedStudents = getAllowedStudentIdsForUser(db, user);

    // Scoped permissions
    let permissions = db.permissions;
    if ((user.roleCode === 'parent' || user.roleCode === 'student') && allowedStudents) {
      permissions = permissions.filter((p) => allowedStudents.has(p.student_id));
    } else if (
      ['teacher', 'subject_supervisor', 'control_room', 'supermarket_staff'].includes(user.roleCode)
    ) {
      permissions = [];
    } else if (secScope) {
      permissions = permissions.filter((p) => p.section_id === secScope);
    }

    // Scoped disciplinary (Teachers & Subject Supervisors & Control Room & Supermarket Staff have NO access)
    let disciplinary = db.disciplinaryCases;
    if (user.roleCode === 'dr_dalia') {
      disciplinary = disciplinary.filter((c) => c.escalated_to_dalia);
    } else if (
      secScope &&
      ![
        'teacher',
        'subject_supervisor',
        'reception',
        'parent',
        'student',
        'control_room',
        'supermarket_staff',
      ].includes(user.roleCode)
    ) {
      disciplinary = disciplinary.filter((c) => c.section_id === secScope);
    } else if (user.roleCode === 'reception') {
      disciplinary = disciplinary.filter((c) =>
        ['parent_notified', 'executed', 'closed'].includes(c.status)
      );
    } else if ((user.roleCode === 'parent' || user.roleCode === 'student') && allowedStudents) {
      disciplinary = disciplinary.filter(
        (c) =>
          allowedStudents.has(c.student_id) &&
          ['parent_notified', 'executed', 'closed'].includes(c.status)
      );
    } else {
      disciplinary = [];
    }
    disciplinary = disciplinary.map((c) => sanitizeCaseForRole(c, user));

    // Scoped exams (only control_room & dr_dalia oversee control exams)
    const exams =
      user.roleCode === 'dr_dalia' || user.roleCode === 'control_room' ? db.exams : [];

    const notifications = db.notifications
      .filter((n) => {
        if (user.roleCode === 'parent') return n.parent_id === user.parentId;
        if (n.recipient_role) {
          if (n.recipient_role !== user.roleCode) return false;
          if (n.section_id && secScope && n.section_id !== secScope) return false;
          return true;
        }
        return false;
      })
      .slice(0, 10);

    const buildSectionSummary = (secId: string): SectionExecutiveSummary => {
      const sec = db.sections.find((s) => s.id === secId)!;
      const secStudents = db.students.filter((s) => s.section_id === secId);
      const secStaff = db.staff.filter((s) => s.section_id === secId);
      const secClasses = db.classes.filter((c) => c.section_id === secId && !c.is_archived);
      const secSubjects = db.subjects.filter((sb) => sb.section_id === secId && sb.status === 'active');
      const secAttendance = db.dailyAttendance.filter((a) => a.section_id === secId);
      const presentCount = secAttendance.filter((a) => a.status === 'present' || a.status === 'late').length;
      const attendanceRate = secAttendance.length > 0 ? Math.round((presentCount / secAttendance.length) * 100) : 100;
      const secPerms = db.permissions.filter((p) => p.section_id === secId && ['new', 'under_review'].includes(p.status));
      const secDisc = db.disciplinaryCases.filter((c) => c.section_id === secId && !['closed', 'executed'].includes(c.status));
      const secExams = db.exams.filter((e) => e.section_id === secId);
      const secGrades = db.academicGrades.filter((g) => g.section_id === secId);
      const avg =
        secGrades.length > 0
          ? Math.round(secGrades.reduce((sum, g) => sum + (g.score / g.max_score) * 100, 0) / secGrades.length)
          : 0;
      const directorStaff = db.staff.find(
        (s) => s.section_id === secId && (s.role_code === 'american_director' || s.role_code === 'private_director')
      );

      return {
        sectionId: sec.id,
        sectionCode: sec.code,
        sectionNameAr: sec.name_ar,
        sectionNameEn: sec.name_en,
        directorName: directorStaff?.full_name || sec.director_name,
        studentsCount: secStudents.length,
        staffCount: secStaff.length,
        teachersCount: secStaff.filter((s) => s.role_code === 'teacher').length,
        classesCount: secClasses.length,
        subjectsCount: secSubjects.length,
        attendanceRate,
        pendingPermissions: secPerms.length,
        activeDisciplinary: secDisc.length,
        examsCount: secExams.length,
        approvedExamsCount: secExams.filter((e) => e.status === 'results_approved').length,
        academicAverage: avg,
      };
    };

    const metrics: { label: string; value: number | string; hint?: string }[] = [];
    let sectionSummaries: SectionExecutiveSummary[] | undefined;
    let pendingDecisions: DashboardStats['pendingDecisions'];
    let departmentStatuses: DashboardStats['departmentStatuses'];
    let financialSummary = user.roleCode === 'dr_dalia' ? db.financialSummary : undefined;
    let directorAdministrativeSummaries: DashboardStats['directorAdministrativeSummaries'];
    let supermarketProfitsSummary: DashboardStats['supermarketProfitsSummary'];

    if (user.roleCode === 'dr_dalia') {
      sectionSummaries = db.sections.map((s) => buildSectionSummary(s.id));
      const totalAttendance = db.dailyAttendance.length;
      const presentAttendance = db.dailyAttendance.filter((a) => a.status === 'present' || a.status === 'late').length;
      const attPct = totalAttendance > 0 ? `${Math.round((presentAttendance / totalAttendance) * 100)}%` : '100%';

      metrics.push(
        { label: 'إجمالي طلاب المدرسة', value: db.students.length, hint: 'الأمريكي + الخاص' },
        { label: 'إجمالي الموظفين والمعلمين', value: db.staff.length, hint: 'كادر نشط' },
        { label: 'حالات مصعّدة إليك', value: disciplinary.filter((c) => c.status === 'pending_approval').length, hint: 'بانتظار اعتمادك' },
        { label: 'نسبة الحضور اليومي', value: attPct, hint: `${db.exams.filter((e) => e.status === 'completed').length} نتيجة تنتظر الاعتماد` }
      );

      pendingDecisions = [
        ...disciplinary
          .filter((c) => c.status === 'pending_approval')
          .map((c) => ({
            id: c.id,
            type: 'disciplinary' as const,
            title: c.has_investigation
              ? `محضر تحقيق مصعّد: ${c.student_name} (${c.proposed_action_name})`
              : `قرار تأديبي مصعّد: ${c.student_name} (${c.proposed_action_name})`,
            sectionName: c.section_name_ar,
            targetTab: 'disciplinary',
            createdAt: c.updated_at,
          })),
        ...db.exams
          .filter((e) => e.status === 'completed')
          .map((e) => ({
            id: e.id,
            type: 'exam_results' as const,
            title: `اعتماد نتائج امتحان: ${e.subject_name} (${e.grade_level})`,
            sectionName: e.section_name_ar,
            targetTab: 'control',
            createdAt: e.created_at,
          })),
      ];

      const todayStr = new Date().toISOString().slice(0, 10);
      const todaySales = db.supermarketSales.filter((s) => s.created_at.slice(0, 10) === todayStr);
      const todaySupermarketRevenue = Number(
        todaySales.reduce((acc, s) => acc + s.total_amount, 0).toFixed(2)
      );
      const supermarketRevenue = Number(
        db.supermarketSales.reduce((acc, s) => acc + s.total_amount, 0).toFixed(2)
      );
      const todayClosed = db.supermarketClosures.some((c) => c.closure_date === todayStr);
      supermarketProfitsSummary = {
        todayRevenue: todaySupermarketRevenue,
        todaySalesCount: todaySales.length,
        totalAllTimeRevenue: supermarketRevenue,
        todayClosed,
        closures: db.supermarketClosures.slice(0, 10),
      };

      departmentStatuses = [
        {
          code: 'american_affairs',
          nameAr: 'إدارة القسم الأمريكي',
          activeItems: db.permissions.filter((p) => p.section_code === 'american' && p.status === 'new').length,
          staffCount: db.staff.filter((s) => s.section_id === db.sections[0]?.id).length,
          statusLabel: 'تعمل بكفاءة',
        },
        {
          code: 'private_affairs',
          nameAr: 'إدارة القسم الخاص',
          activeItems: db.permissions.filter((p) => p.section_code === 'private' && p.status === 'new').length,
          staffCount: db.staff.filter((s) => s.section_id === db.sections[1]?.id).length,
          statusLabel: 'تعمل بكفاءة',
        },
        {
          code: 'control',
          nameAr: 'إدارة الكنترول والامتحانات',
          activeItems: db.exams.filter((e) => e.status !== 'results_approved').length,
          staffCount: db.staff.filter((s) => s.role_code === 'control_room').length,
          statusLabel: 'نشط',
        },
        {
          code: 'supermarket',
          nameAr: 'أرباح السوبر ماركت (نهاية اليوم)',
          activeItems: todaySales.length,
          staffCount: db.staff.filter((s) => s.role_code === 'supermarket_staff').length,
          statusLabel: `${todaySupermarketRevenue.toLocaleString('en-US')} ج.م اليوم`,
        },
        {
          code: 'reception_desk',
          nameAr: 'الاستقبال وشؤون الزوار',
          activeItems: db.visitors.filter((v) => !v.check_out_at).length,
          staffCount: db.staff.filter((s) => s.role_code === 'reception').length,
          statusLabel: 'نشط',
        },
      ];
    } else if (isSectionDirector(user) && secScope) {
      const sum = buildSectionSummary(secScope);
      sectionSummaries = [sum];
      metrics.push(
        { label: 'طلاب القسم المسجلين', value: sum.studentsCount, hint: `${sum.classesCount} فصول نشطة` },
        { label: 'أذونات بانتظار المراجعة', value: sum.pendingPermissions, hint: sum.sectionNameEn },
        { label: 'إجراءات تأديبية بالقسم', value: sum.activeDisciplinary, hint: 'قيد المتابعة' },
        { label: 'نسبة الحضور بالقسم', value: `${sum.attendanceRate}%`, hint: `${sum.subjectsCount} مادة مفعّلة` }
      );
      directorAdministrativeSummaries = db.specialistCases
        .filter((c) => c.section_id === secScope && c.non_sensitive_summary && c.shared_with_director_at)
        .map((c) => ({
          caseCode: c.case_code,
          studentName: c.student_name,
          sectionNameAr: c.section_name_ar,
          specialistName: c.specialist_name,
          summary: c.non_sensitive_summary!,
          sharedAt: c.shared_with_director_at!,
        }));
    } else if (user.roleCode === 'specialist') {
      const staffId = user.staffId || user.id;
      const myCases = db.specialistCases.filter(
        (c) => c.specialist_staff_id === staffId || c.delegated_staff_ids.includes(staffId)
      );
      const totalSessions = myCases.reduce((acc, c) => acc + c.sessions.length, 0);
      const upcomingAppointments = myCases.reduce(
        (acc, c) => acc + c.parent_appointments.filter((a) => a.status === 'scheduled').length,
        0
      );
      metrics.push(
        { label: 'الحالات المسندة إليك', value: myCases.length, hint: 'حالات سرية خاصة بك فقط' },
        { label: 'حالات قيد المتابعة النشطة', value: myCases.filter((c) => c.progress_status === 'active').length },
        { label: 'جلسات المتابعة الموثقة', value: totalSessions },
        { label: 'مواعيد أولياء الأمور المجدولة', value: upcomingAppointments }
      );
    } else if (user.roleCode === 'subject_supervisor') {
      const mySubjects = db.subjects.filter((s) => (!secScope || s.section_id === secScope) && s.status === 'active');
      const secTeachers = db.staff.filter((s) => s.role_code === 'teacher' && (!secScope || s.section_id === secScope));
      const secActivities = db.teacherActivities.filter((a) => !secScope || a.section_id === secScope);
      metrics.push(
        { label: 'المواد الدراسية بالقسم', value: mySubjects.length },
        { label: 'معلمو القسم', value: secTeachers.length },
        { label: 'ملفات PDF المنشأة', value: secActivities.filter((a) => a.activity_type === 'pdf_created').length },
        { label: 'جلسات المساعد الذكي', value: secActivities.filter((a) => a.activity_type === 'ai_assistant').length }
      );
    } else if (user.roleCode === 'student_supervisor') {
      metrics.push(
        { label: 'وقائع جديدة للمراجعة', value: disciplinary.filter((c) => c.status === 'new' || c.status === 'under_review').length },
        { label: 'محاضر تحقيق مرفوعة', value: disciplinary.filter((c) => c.has_investigation).length },
        { label: 'حالات بانتظار الاعتماد', value: disciplinary.filter((c) => c.status === 'pending_approval').length },
        { label: 'أذونات معتمدة اليوم', value: permissions.filter((p) => p.status === 'approved').length }
      );
    } else if (user.roleCode === 'reception') {
      metrics.push(
        { label: 'أذونات معتمدة جاهزة للتسليم', value: db.permissions.filter((p) => p.status === 'approved').length },
        { label: 'أذونات قيد المراجعة', value: db.permissions.filter((p) => p.status === 'new' || p.status === 'under_review').length },
        { label: 'إخطارات تأديبية للتسليم', value: disciplinary.filter((c) => c.status === 'parent_notified' && !c.parent_signature).length },
        { label: 'سجل الزوار اليوم', value: db.visitors.filter((v) => !v.check_out_at).length, hint: 'زوار متواجدون حاليًا' }
      );
    } else if (user.roleCode === 'teacher') {
      const myActs = db.teacherActivities.filter((a) => a.teacher_staff_id === (user.staffId || user.id));
      metrics.push(
        { label: 'الفصول المسندة إليك', value: user.assignedClassIds?.length || 0 },
        { label: 'الطلاب في فصولك', value: allowedStudents?.size || 0 },
        { label: 'ملفات PDF المنشأة', value: myActs.filter((a) => a.activity_type === 'pdf_created').length },
        { label: 'استخدامات المساعد الذكي', value: myActs.filter((a) => a.activity_type === 'ai_assistant').length }
      );
    } else if (user.roleCode === 'control_room') {
      const absentCount = db.examAttendance.filter((a) => a.status === 'absent').length;
      const unapprovedExams = db.exams.filter((e) => e.status !== 'results_approved').length;
      metrics.push(
        { label: 'إجمالي الامتحانات', value: db.exams.length },
        { label: 'عدد اللجان النشطة', value: db.examRooms.length },
        { label: 'حالات الغياب المرصودة', value: absentCount },
        { label: 'امتحانات بانتظار اعتماد النتائج', value: unapprovedExams }
      );
    } else if (user.roleCode === 'parent') {
      const approvedGrades = db.examGrades.filter(
        (g) => allowedStudents?.has(g.student_id) && g.is_approved
      ).length;
      metrics.push(
        { label: 'الأبناء المسجلون', value: allowedStudents?.size || 0 },
        { label: 'طلبات الأذونات', value: permissions.length },
        { label: 'الإشعارات غير المقروءة', value: notifications.filter((n) => !n.is_read).length },
        { label: 'النتائج المعتمدة المتاحة', value: approvedGrades }
      );
    } else if (user.roleCode === 'supermarket_staff') {
      const todayStr = new Date().toISOString().slice(0, 10);
      const todaySales = db.supermarketSales.filter((s) => s.created_at.slice(0, 10) === todayStr);
      const todayRev = Number(todaySales.reduce((acc, s) => acc + s.total_amount, 0).toFixed(2));
      const lowStock = db.supermarketProducts.filter((p) => p.is_active && p.stock <= p.min_stock).length;
      metrics.push(
        { label: 'مبيعات اليوم', value: `${todayRev.toLocaleString('en-US')} ج.م`, hint: `${todaySales.length} فاتورة` },
        { label: 'إجمالي الفواتير المسجلة', value: db.supermarketSales.length },
        { label: 'الأصناف المتاحة', value: db.supermarketProducts.filter((p) => p.is_active).length },
        { label: 'تنبيهات نقص المخزون', value: lowStock }
      );
    } else if (user.roleCode === 'student') {
      const approvedExamResults = db.examGrades.filter((g) => allowedStudents?.has(g.student_id) && g.is_approved).length;
      const approvedTermGrades = db.academicGrades.filter((g) => allowedStudents?.has(g.student_id) && g.is_approved).length;
      const st = db.students.find((s) => s.id === user.studentId);
      metrics.push(
        { label: 'الفصل الدراسي', value: st?.class_name || '—', hint: st?.section_name_ar },
        { label: 'حصص الجدول الأسبوعي', value: db.schedules.filter((sc) => sc.class_id === st?.class_id).length },
        { label: 'النتائج المعتمدة', value: approvedExamResults + approvedTermGrades },
        { label: 'سجل الحضور', value: db.dailyAttendance.filter((a) => a.student_id === user.studentId).length }
      );
    }

    res.json({
      roleCode: user.roleCode,
      appMode: db.appMode,
      supabaseConnected: isSupabaseConnected(),
      metrics,
      recentPermissions: permissions.slice(0, 5),
      recentDisciplinary: disciplinary.slice(0, 5),
      upcomingExams: exams.slice(0, 5),
      notifications: notifications.slice(0, 8),
      sectionSummaries,
      pendingDecisions,
      departmentStatuses,
      financialSummary,
      directorAdministrativeSummaries,
      supermarketProfitsSummary,
    });
  });

  // ---------------- PERMISSIONS MODULE ----------------
  app.get(
    '/api/permissions',
    requireRole([
      'dr_dalia',
      'american_director',
      'private_director',
      'student_supervisor',
      'specialist',
      'reception',
      'parent',
      'student',
    ]),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const user = req.user!;
      let list = db.permissions;

      if (user.roleCode === 'parent' || user.roleCode === 'student') {
        const allowed = getAllowedStudentIdsForUser(db, user)!;
        list = list.filter((p) => allowed.has(p.student_id));
      } else {
        const secScope = getUserSectionScopeId(db, user);
        if (secScope) {
          list = list.filter((p) => p.section_id === secScope);
        }
      }

      res.json({ permissions: list });
    }
  );

  app.post(
    '/api/permissions',
    requireRole([
      'parent',
      'student',
      'reception',
      'student_supervisor',
      'specialist',
      'american_director',
      'private_director',
    ]),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        student_id: z.string().min(1),
        reason: z.string().min(5, 'يرجى كتابة سبب الإذن بوضوح'),
        request_source: z.enum(['parent_portal', 'reception_walkin', 'reception_phone']).optional(),
        permission_date: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الإذن غير صالحة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const student = db.students.find((s) => s.id === parsed.data.student_id);
      if (!student) {
        res.status(404).json({ error: 'الطالب غير موجود في قاعدة البيانات' });
        return;
      }

      if (user.roleCode === 'parent' || user.roleCode === 'student') {
        const allowed = getAllowedStudentIdsForUser(db, user)!;
        if (!allowed.has(student.id)) {
          res.status(403).json({ error: 'لا يمكنك تقديم إذن لطالب غير مرتبط بحسابك' });
          return;
        }
      }

      const secScope = getUserSectionScopeId(db, user);
      if (secScope && student.section_id !== secScope) {
        res.status(403).json({ error: 'الطالب لا يتبع قسمك' });
        return;
      }

      const section = db.sections.find((s) => s.id === student.section_id)!;
      const cls = db.classes.find((c) => c.id === student.class_id)!;

      // CRITICAL WORKFLOW RULE: Automatically route to Section Director (NEVER auto-route to Dr. Dalia!)
      const reviewerRole: RoleCode =
        section.code === 'american' ? 'american_director' : 'private_director';
      const reviewer = db.staff.find((s) => s.role_code === reviewerRole && s.is_active);

      const source =
        user.roleCode === 'parent' || user.roleCode === 'student'
          ? 'parent_portal'
          : parsed.data.request_source || 'reception_walkin';

      const permId = uid();
      const nowIso = new Date().toISOString();
      const permNum = `PRM-2026-${String(db.permissions.length + 1).padStart(3, '0')}`;

      const record: PermissionRecord = {
        id: permId,
        permission_number: permNum,
        student_id: student.id,
        student_name: student.full_name,
        section_id: section.id,
        section_code: section.code,
        section_name_ar: section.name_ar,
        stage_id: student.stage_id,
        class_id: cls.id,
        class_name: cls.class_name,
        grade_level: cls.grade_level,
        reason: parsed.data.reason.trim(),
        request_source: source,
        requested_by_name: user.fullName,
        assigned_reviewer_id: reviewer?.id,
        assigned_reviewer_name: reviewer?.full_name || section.director_name,
        status: 'new',
        permission_date: parsed.data.permission_date || nowIso.slice(0, 10),
        created_at: nowIso,
        updated_at: nowIso,
        approvals: [
          {
            id: uid(),
            permission_id: permId,
            actor_name: user.fullName,
            actor_role: user.roleNameAr,
            previous_status: null,
            new_status: 'new',
            decision_notes:
              source === 'parent_portal'
                ? 'تم تقديم الطلب من حساب ولي الأمر / الطالب'
                : source === 'reception_phone'
                ? 'تم تسجيل الطلب هاتفيًا عبر الاستقبال'
                : 'تم تسجيل الطلب عبر الإشراف / الاستقبال',
            created_at: nowIso,
          },
        ],
      };

      db.permissions.unshift(record);
      appendAuditLog(
        db,
        user,
        'permissions',
        'create',
        'permission',
        permId,
        `إنشاء طلب إذن رقم ${permNum} للطالب ${student.full_name} وإحالته إلى ${record.assigned_reviewer_name}`
      );
      saveDb(db);
      res.status(201).json({ permission: record });
    }
  );

  app.post(
    '/api/permissions/:id/transition',
    requireRole(['american_director', 'private_director', 'student_supervisor', 'specialist', 'reception']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        new_status: z.enum(['under_review', 'approved', 'rejected', 'handed_over', 'closed']),
        decision_notes: z.string().optional(),
        parent_pickup_signature: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات تحديث حالة الإذن غير صالحة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const perm = db.permissions.find((p) => p.id === req.params.id);
      if (!perm) {
        res.status(404).json({ error: 'طلب الإذن غير موجود' });
        return;
      }

      const secScope = getUserSectionScopeId(db, user);
      if (secScope && perm.section_id !== secScope) {
        res.status(403).json({ error: 'هذا الطلب لا يتبع قسمك' });
        return;
      }

      const targetStatus = parsed.data.new_status as PermissionStatus;

      if (['under_review', 'approved', 'rejected'].includes(targetStatus)) {
        if (!['american_director', 'private_director', 'student_supervisor', 'specialist'].includes(user.roleCode)) {
          res.status(403).json({ error: 'مراجعة واعتماد الإذن من صلاحية المشرف أو الأخصائي أو مديرة القسم فقط' });
          return;
        }
      }

      if (targetStatus === 'handed_over') {
        if (perm.status !== 'approved') {
          res.status(400).json({ error: 'لا يمكن تسليم الإذن قبل اعتماده رسميًا' });
          return;
        }
        if (!parsed.data.parent_pickup_signature?.trim()) {
          res.status(400).json({ error: 'يرجى تسجيل توقيع ولي الأمر باستلام الإذن' });
          return;
        }
      }

      if (targetStatus === 'closed' && !['handed_over', 'rejected', 'approved'].includes(perm.status)) {
        res.status(400).json({ error: 'لا يمكن إغلاق الطلب قبل استكمال دورته' });
        return;
      }

      const prevStatus = perm.status;
      const nowIso = new Date().toISOString();
      perm.status = targetStatus;
      perm.updated_at = nowIso;

      if (targetStatus === 'approved') {
        perm.approved_by_name = user.fullName;
        perm.approved_at = nowIso;
      }
      if (targetStatus === 'rejected') {
        perm.rejection_reason = parsed.data.decision_notes || 'تم الرفض من إدارة القسم';
      }
      if (targetStatus === 'handed_over') {
        perm.parent_pickup_signature = parsed.data.parent_pickup_signature!.trim();
        perm.handed_over_at = nowIso;
      }

      perm.approvals.push({
        id: uid(),
        permission_id: perm.id,
        actor_name: user.fullName,
        actor_role: user.roleNameAr,
        previous_status: prevStatus,
        new_status: targetStatus,
        decision_notes: parsed.data.decision_notes,
        created_at: nowIso,
      });

      if (targetStatus === 'approved' || targetStatus === 'rejected') {
        const linkedParents = db.parents.filter((pr) => pr.student_ids.includes(perm.student_id));
        linkedParents.forEach((pr) => {
          db.notifications.unshift({
            id: uid(),
            parent_id: pr.id,
            student_id: perm.student_id,
            student_name: perm.student_name,
            category: 'permission',
            reference_id: perm.id,
            title:
              targetStatus === 'approved'
                ? `تمت الموافقة على إذن خروج (${perm.permission_number})`
                : `تم رفض طلب إذن الخروج (${perm.permission_number})`,
            message:
              targetStatus === 'approved'
                ? `وافقت ${user.fullName} على طلب إذن الخروج للطالب/ة ${perm.student_name}. يرجى التوجه للاستقبال لتوقيع الاستلام.`
                : `تم رفض طلب إذن الخروج للطالب/ة ${perm.student_name}. السبب: ${perm.rejection_reason}`,
            is_read: false,
            created_at: nowIso,
          });
        });
      }

      appendAuditLog(
        db,
        user,
        'permissions',
        `status_${targetStatus}`,
        'permission',
        perm.id,
        `تغيير حالة الإذن ${perm.permission_number} من ${prevStatus} إلى ${targetStatus}`
      );
      saveDb(db);
      res.json({ permission: perm });
    }
  );

  // ---------------- DISCIPLINARY MODULE ----------------
  app.get('/api/disciplinary/actions', (_req, res) => {
    const db = loadDb();
    res.json({ actions: db.disciplinaryActions });
  });

  app.post(
    '/api/disciplinary/actions',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        name_ar: z.string().min(3),
        name_en: z.string().min(2),
        description: z.string().optional(),
        requires_escalation: z.boolean().default(false),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات نوع الإجراء غير مكتملة' });
        return;
      }
      const db = loadDb();
      const action = {
        id: uid(),
        code: `custom_${Date.now()}`,
        name_ar: parsed.data.name_ar.trim(),
        name_en: parsed.data.name_en.trim(),
        description: parsed.data.description?.trim(),
        requires_escalation: parsed.data.requires_escalation,
        is_active: true,
      };
      db.disciplinaryActions.push(action);
      appendAuditLog(
        db,
        req.user!,
        'disciplinary',
        'create_action_type',
        'disciplinary_action',
        action.id,
        `إضافة نوع إجراء تأديبي جديد: ${action.name_ar}`
      );
      saveDb(db);
      res.status(201).json({ action });
    }
  );

  app.patch(
    '/api/disciplinary/actions/:id',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        name_ar: z.string().min(3).optional(),
        description: z.string().optional(),
        requires_escalation: z.boolean().optional(),
        is_active: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات التعديل غير صالحة' });
        return;
      }
      const db = loadDb();
      const action = db.disciplinaryActions.find((a) => a.id === req.params.id);
      if (!action) {
        res.status(404).json({ error: 'نوع الإجراء غير موجود' });
        return;
      }
      Object.assign(action, parsed.data);
      appendAuditLog(
        db,
        req.user!,
        'disciplinary',
        'update_action_type',
        'disciplinary_action',
        action.id,
        `تعديل نوع الإجراء التأديبي: ${action.name_ar}`
      );
      saveDb(db);
      res.json({ action });
    }
  );

  app.get(
    '/api/disciplinary',
    requireRole([
      'dr_dalia',
      'american_director',
      'private_director',
      'student_supervisor',
      'specialist',
      'reception',
      'parent',
      'student',
    ]),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const user = req.user!;
      const secScope = getUserSectionScopeId(db, user);
      let cases = db.disciplinaryCases;

      if (user.roleCode === 'dr_dalia') {
        cases = cases.filter((c) => c.escalated_to_dalia);
      } else if (
        ['american_director', 'private_director', 'student_supervisor', 'specialist'].includes(
          user.roleCode
        ) &&
        secScope
      ) {
        cases = cases.filter((c) => c.section_id === secScope);
      } else if (user.roleCode === 'reception') {
        cases = cases.filter((c) => ['approved', 'parent_notified', 'executed', 'closed'].includes(c.status));
      } else if (user.roleCode === 'parent' || user.roleCode === 'student') {
        const allowed = getAllowedStudentIdsForUser(db, user)!;
        cases = cases.filter(
          (c) =>
            allowed.has(c.student_id) &&
            ['parent_notified', 'executed', 'closed'].includes(c.status)
        );
      }

      res.json({ cases: cases.map((c) => sanitizeCaseForRole(c, user)) });
    }
  );

  app.post(
    '/api/disciplinary',
    requireRole(['student_supervisor', 'specialist']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        student_id: z.string().min(1),
        incident_date: z.string().min(4),
        incident_details: z.string().min(10, 'يرجى كتابة تفاصيل الواقعة بشكل واضح'),
        proposed_action_id: z.string().min(1),
        supervisor_notes: z.string().optional(),
        student_response: z.string().optional(),
        confidential_specialist_notes: z.string().optional(),
        has_investigation: z.boolean().optional(),
        investigation_report: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الواقعة غير مكتملة' });
        return;
      }
      const hasInvestigation = Boolean(parsed.data.has_investigation);
      const investigationText = parsed.data.investigation_report?.trim() || '';
      if (hasInvestigation && investigationText.length < 10) {
        res.status(400).json({ error: 'يرجى كتابة نص محضر التحقيق الرسمي بالتفصيل (10 أحرف على الأقل)' });
        return;
      }

      const db = loadDb();
      const user = req.user!;
      const student = db.students.find((s) => s.id === parsed.data.student_id);
      if (!student) {
        res.status(404).json({ error: 'الطالب غير موجود' });
        return;
      }
      const secScope = getUserSectionScopeId(db, user);
      if (secScope && student.section_id !== secScope) {
        res.status(403).json({ error: 'الطالب لا يتبع قسمك' });
        return;
      }

      const action = db.disciplinaryActions.find((a) => a.id === parsed.data.proposed_action_id);
      if (!action) {
        res.status(404).json({ error: 'نوع الإجراء التأديبي غير موجود' });
        return;
      }

      const section = db.sections.find((s) => s.id === student.section_id)!;
      const cls = db.classes.find((c) => c.id === student.class_id)!;
      const caseId = uid();
      const nowIso = new Date().toISOString();
      const caseNum = `DSC-2026-${String(db.disciplinaryCases.length + 1).padStart(3, '0')}`;
      const sectionDirectorRole: RoleCode =
        section.code === 'american' ? 'american_director' : 'private_director';

      // CRITICAL: Investigations & cases from supervisors/specialists go FIRST to the Section Director.
      // Only the Section Director decides if a case/investigation should be immediately forwarded to Dr. Dalia!
      const newCase: DisciplinaryCaseRecord = {
        id: caseId,
        case_number: caseNum,
        student_id: student.id,
        student_name: student.full_name,
        section_id: section.id,
        section_code: section.code,
        section_name_ar: section.name_ar,
        stage_id: student.stage_id,
        class_id: cls.id,
        class_name: cls.class_name,
        grade_level: cls.grade_level,
        incident_date: parsed.data.incident_date,
        incident_details: parsed.data.incident_details.trim(),
        proposed_action_id: action.id,
        proposed_action_name: action.name_ar,
        requires_escalation: action.requires_escalation,
        reported_by_staff_id: user.staffId || user.id,
        reported_by_name: user.fullName,
        supervisor_notes: parsed.data.supervisor_notes?.trim(),
        student_response: parsed.data.student_response?.trim(),
        confidential_specialist_notes: parsed.data.confidential_specialist_notes?.trim(),
        status: hasInvestigation || action.requires_escalation ? 'pending_approval' : 'new',
        escalated_to_dalia: false,
        assigned_approver_role: sectionDirectorRole,
        has_investigation: hasInvestigation,
        investigation_report: hasInvestigation ? investigationText : undefined,
        investigation_submitted_at: hasInvestigation ? nowIso : undefined,
        sent_to_section_director_at: hasInvestigation ? nowIso : undefined,
        created_at: nowIso,
        updated_at: nowIso,
        approvals: [
          {
            id: uid(),
            case_id: caseId,
            actor_name: user.fullName,
            actor_role: user.roleNameAr,
            previous_status: null,
            new_status: hasInvestigation || action.requires_escalation ? 'pending_approval' : 'new',
            action_taken: action.name_ar,
            notes: hasInvestigation
              ? 'تسجيل واقعة ومحضر تحقيق رسمي وإرساله إلى مديرة القسم للمراجعة'
              : 'تسجيل واقعة وإحالتها إلى مديرة القسم المختصة',
            created_at: nowIso,
          },
        ],
      };

      db.disciplinaryCases.unshift(newCase);

      // Notify Section Director immediately when an investigation or disciplinary case is submitted
      db.notifications.unshift({
        id: uid(),
        parent_id: '',
        student_id: student.id,
        student_name: student.full_name,
        recipient_role: sectionDirectorRole,
        section_id: section.id,
        category: hasInvestigation ? 'investigation' : 'disciplinary',
        reference_id: caseId,
        title: hasInvestigation
          ? `محضر تحقيق جديد للمراجعة (${caseNum})`
          : `واقعة تأديبية جديدة بالقسم (${caseNum})`,
        message: hasInvestigation
          ? `رفع ${user.fullName} محضر تحقيق رسمي للطالب/ة ${student.full_name} (${cls.class_name}). يرجى مراجعته وتقرير التصعيد إلى د. داليا من عدمه.`
          : `سجل ${user.fullName} واقعة جديدة للطالب/ة ${student.full_name} (${action.name_ar}).`,
        is_read: false,
        created_at: nowIso,
      });

      appendAuditLog(
        db,
        user,
        'disciplinary',
        hasInvestigation ? 'submit_investigation' : 'create_case',
        'disciplinary_case',
        caseId,
        `${hasInvestigation ? 'رفع محضر تحقيق رسمي' : 'تسجيل واقعة'} رقم ${caseNum} للطالب ${student.full_name} إلى مديرة القسم`
      );
      saveDb(db);
      res.status(201).json({ caseItem: sanitizeCaseForRole(newCase, user) });
    }
  );

  app.post(
    '/api/disciplinary/:id/transition',
    requireRole([
      'student_supervisor',
      'specialist',
      'american_director',
      'private_director',
      'dr_dalia',
      'reception',
      'parent',
    ]),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        new_status: z
          .enum([
            'under_review',
            'pending_approval',
            'approved',
            'parent_notified',
            'executed',
            'closed',
          ])
          .optional(),
        supervisor_notes: z.string().optional(),
        student_response: z.string().optional(),
        confidential_specialist_notes: z.string().optional(),
        has_investigation: z.boolean().optional(),
        investigation_report: z.string().optional(),
        escalate_to_dalia: z.boolean().optional(),
        notes: z.string().optional(),
        parent_signature: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات تحديث الإجراء التأديبي غير صالحة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const c = db.disciplinaryCases.find((item) => item.id === req.params.id);
      if (!c) {
        res.status(404).json({ error: 'الحالة التأديبية غير موجودة' });
        return;
      }

      const secScope = getUserSectionScopeId(db, user);
      if (isSectionDirector(user) && secScope && c.section_id !== secScope) {
        res.status(403).json({ error: 'لا يمكنك إدارة حالة خارج قسمك' });
        return;
      }

      if (user.roleCode === 'parent') {
        const allowed = getAllowedStudentIdsForUser(db, user)!;
        if (!allowed.has(c.student_id)) {
          res.status(403).json({ error: 'غير مصرح' });
          return;
        }
        if (!parsed.data.parent_signature?.trim()) {
          res.status(400).json({ error: 'يرجى إدخال توقيع ولي الأمر لتأكيد الاستلام' });
          return;
        }
        const nowIso = new Date().toISOString();
        c.parent_signature = parsed.data.parent_signature.trim();
        c.parent_signed_at = nowIso;
        c.updated_at = nowIso;
        c.approvals.push({
          id: uid(),
          case_id: c.id,
          actor_name: user.fullName,
          actor_role: user.roleNameAr,
          previous_status: c.status,
          new_status: c.status,
          notes: `تأكيد استلام ولي الأمر للإخطار (${c.parent_signature})`,
          created_at: nowIso,
        });
        appendAuditLog(db, user, 'disciplinary', 'parent_acknowledge', 'disciplinary_case', c.id, `وقّع ولي الأمر استلام الإخطار للحالة ${c.case_number}`);
        saveDb(db);
        res.json({ caseItem: sanitizeCaseForRole(c, user) });
        return;
      }

      if (user.roleCode === 'reception') {
        if (parsed.data.new_status && parsed.data.new_status !== 'parent_notified') {
          res.status(403).json({ error: 'موظف الاستقبال لا يملك صلاحية اعتماد الإجراءات التأديبية' });
          return;
        }
        if (parsed.data.parent_signature?.trim()) {
          const nowIso = new Date().toISOString();
          c.parent_signature = parsed.data.parent_signature.trim();
          c.parent_signed_at = nowIso;
          c.updated_at = nowIso;
          if (c.status === 'approved') c.status = 'parent_notified';
          c.parent_notified_at = c.parent_notified_at || nowIso;
          c.approvals.push({
            id: uid(),
            case_id: c.id,
            actor_name: user.fullName,
            actor_role: user.roleNameAr,
            previous_status: 'approved',
            new_status: c.status,
            notes: `تسجيل توقيع استلام ولي الأمر بالاستقبال (${c.parent_signature})`,
            created_at: nowIso,
          });
          appendAuditLog(db, user, 'disciplinary', 'record_receipt', 'disciplinary_case', c.id, `تسجيل استلام إخطار الحالة ${c.case_number} بالاستقبال`);
          saveDb(db);
          res.json({ caseItem: sanitizeCaseForRole(c, user) });
          return;
        }
      }

      const nowIso = new Date().toISOString();
      const prevStatus = c.status;

      if (parsed.data.supervisor_notes !== undefined) {
        c.supervisor_notes = parsed.data.supervisor_notes.trim();
      }
      if (parsed.data.student_response !== undefined) {
        c.student_response = parsed.data.student_response.trim();
      }
      if (parsed.data.confidential_specialist_notes !== undefined) {
        c.confidential_specialist_notes = parsed.data.confidential_specialist_notes.trim();
      }
      if (parsed.data.investigation_report !== undefined && parsed.data.investigation_report.trim().length > 0) {
        c.has_investigation = true;
        c.investigation_report = parsed.data.investigation_report.trim();
        c.investigation_submitted_at = c.investigation_submitted_at || nowIso;
      }

      if (parsed.data.escalate_to_dalia) {
        if (!isSectionDirector(user)) {
          res.status(403).json({
            error: 'رفع الحالة أو التحقيق إلى د. داليا يتم عبر مديرة القسم المختصة فقط',
          });
          return;
        }
        c.escalated_to_dalia = true;
        c.escalated_to_dalia_by = user.fullName;
        c.escalated_to_dalia_at = nowIso;
        c.assigned_approver_role = 'dr_dalia';
        c.status = 'pending_approval';
        c.updated_at = nowIso;
        c.approvals.push({
          id: uid(),
          case_id: c.id,
          actor_name: user.fullName,
          actor_role: user.roleNameAr,
          previous_status: prevStatus,
          new_status: 'pending_approval',
          notes:
            parsed.data.notes ||
            (c.has_investigation
              ? 'إرسال محضر التحقيق فورًا إلى د. داليا عبر مديرة القسم'
              : 'تصعيد الحالة إلى د. داليا عبر مديرة القسم'),
          created_at: nowIso,
        });

        // Immediate system notification to Dr. Dalia
        db.notifications.unshift({
          id: uid(),
          parent_id: '',
          student_id: c.student_id,
          student_name: c.student_name,
          recipient_role: 'dr_dalia',
          section_id: c.section_id,
          category: c.has_investigation ? 'investigation' : 'disciplinary',
          reference_id: c.id,
          title: c.has_investigation
            ? `محضر تحقيق عاجل من ${user.fullName} (${c.case_number})`
            : `حالة تأديبية مصعّدة من ${user.fullName} (${c.case_number})`,
          message: `أرسلت ${user.fullName} (${c.section_name_ar}) ملف الطالب/ة ${c.student_name} (${c.class_name}) لاتخاذ القرار النهائي.`,
          is_read: false,
          created_at: nowIso,
        });

        appendAuditLog(
          db,
          user,
          'disciplinary',
          'escalate',
          'disciplinary_case',
          c.id,
          `إرسال فوري للحالة/التحقيق ${c.case_number} إلى د. داليا`
        );
        saveDb(db);
        res.json({ caseItem: sanitizeCaseForRole(c, user) });
        return;
      }

      const nextStatus = (parsed.data.new_status || c.status) as DisciplinaryStatus;

      if (nextStatus === 'approved') {
        if (!['american_director', 'private_director', 'dr_dalia'].includes(user.roleCode)) {
          res.status(403).json({ error: 'الاعتماد من صلاحية مديرة القسم أو د. داليا فقط' });
          return;
        }
        if ((c.requires_escalation || c.escalated_to_dalia) && user.roleCode !== 'dr_dalia') {
          res.status(403).json({
            error: 'هذا الإجراء يتطلب تصعيدًا واعتمادًا مباشرًا من د. داليا قبل التنفيذ',
          });
          return;
        }
        c.approved_by_name = user.fullName;
        c.approved_at = nowIso;
      }

      if (['parent_notified', 'executed', 'closed'].includes(nextStatus) && !c.approved_at) {
        res.status(400).json({ error: 'لا يمكن تنفيذ الإجراء أو إبلاغ ولي الأمر قبل الاعتماد الرسمي' });
        return;
      }

      if (nextStatus === 'parent_notified') {
        c.parent_notified_at = nowIso;
        const linkedParents = db.parents.filter((pr) => pr.student_ids.includes(c.student_id));
        linkedParents.forEach((pr) => {
          db.notifications.unshift({
            id: uid(),
            parent_id: pr.id,
            student_id: c.student_id,
            student_name: c.student_name,
            category: 'disciplinary',
            reference_id: c.id,
            title: `إخطار إجراء تأديبي (${c.case_number})`,
            message: `تم إصدار إخطار إجراء تأديبي للطالب/ة ${c.student_name}: ${c.proposed_action_name}. يرجى مراجعة التفاصيل وتأكيد الاستلام.`,
            is_read: false,
            created_at: nowIso,
          });
        });
      }

      c.status = nextStatus;
      c.updated_at = nowIso;
      c.approvals.push({
        id: uid(),
        case_id: c.id,
        actor_name: user.fullName,
        actor_role: user.roleNameAr,
        previous_status: prevStatus,
        new_status: nextStatus,
        action_taken: c.proposed_action_name,
        notes: parsed.data.notes || `تحديث الحالة إلى ${nextStatus}`,
        created_at: nowIso,
      });

      appendAuditLog(
        db,
        user,
        'disciplinary',
        `status_${nextStatus}`,
        'disciplinary_case',
        c.id,
        `تحديث الحالة التأديبية ${c.case_number} من ${prevStatus} إلى ${nextStatus}`
      );
      saveDb(db);
      res.json({ caseItem: sanitizeCaseForRole(c, user) });
    }
  );

  // ---------------- NOTIFICATIONS & VISITORS ----------------
  app.get('/api/notifications', (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.user!;
    const secScope = getUserSectionScopeId(db, user);
    const list = db.notifications.filter((n) => {
      if (user.roleCode === 'parent') return n.parent_id === user.parentId;
      if (n.recipient_role) {
        if (n.recipient_role !== user.roleCode) return false;
        if (n.section_id && secScope && n.section_id !== secScope) return false;
        return true;
      }
      return false;
    });
    res.json({ notifications: list });
  });

  app.post('/api/notifications/:id/read', (req: AuthedRequest, res) => {
    const db = loadDb();
    const n = db.notifications.find((item) => item.id === req.params.id);
    if (n) {
      if (req.user!.roleCode === 'parent' && n.parent_id !== req.user!.parentId) {
        res.status(403).json({ error: 'غير مصرح' });
        return;
      }
      if (n.recipient_role && n.recipient_role !== req.user!.roleCode) {
        res.status(403).json({ error: 'غير مصرح' });
        return;
      }
      n.is_read = true;
      saveDb(db);
    }
    res.json({ ok: true });
  });

  app.get(
    '/api/visitors',
    requireRole(['reception', 'dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const secScope = getUserSectionScopeId(db, req.user!);
      const visitors = secScope
        ? db.visitors.filter((v) => !v.section_id || v.section_id === secScope)
        : db.visitors;
      res.json({ visitors });
    }
  );

  app.post(
    '/api/visitors',
    requireRole(['reception', 'dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        visitor_name: z.string().min(3),
        phone: z.string().min(6),
        national_id: z.string().optional(),
        purpose: z.string().min(3),
        section_id: z.string().optional(),
        related_student_name: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الزائر غير مكتملة' });
        return;
      }
      const db = loadDb();
      const sec = parsed.data.section_id
        ? db.sections.find((s) => s.id === parsed.data.section_id)
        : undefined;
      const visitor = {
        id: uid(),
        visitor_name: parsed.data.visitor_name.trim(),
        phone: parsed.data.phone.trim(),
        national_id: parsed.data.national_id?.trim(),
        purpose: parsed.data.purpose.trim(),
        section_id: sec?.id,
        section_name_ar: sec?.name_ar,
        related_student_name: parsed.data.related_student_name?.trim(),
        check_in_at: new Date().toISOString(),
        recorded_by_name: req.user!.fullName,
      };
      db.visitors.unshift(visitor);
      appendAuditLog(db, req.user!, 'reception', 'visitor_checkin', 'visitor', visitor.id, `تسجيل دخول زائر: ${visitor.visitor_name}`);
      saveDb(db);
      res.status(201).json({ visitor });
    }
  );

  app.post(
    '/api/visitors/:id/checkout',
    requireRole(['reception', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const v = db.visitors.find((item) => item.id === req.params.id);
      if (!v) {
        res.status(404).json({ error: 'الزائر غير موجود' });
        return;
      }
      v.check_out_at = new Date().toISOString();
      saveDb(db);
      res.json({ visitor: v });
    }
  );

  // ---------------- EXAMINATION CONTROL ROOM ----------------
  app.get(
    '/api/control/overview',
    requireRole(['control_room', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const filterSec = getUserSectionScopeId(db, req.user!);
      const exams = filterSec ? db.exams.filter((e) => e.section_id === filterSec) : db.exams;
      const examIds = new Set(exams.map((e) => e.id));
      res.json({
        exams,
        rooms: db.examRooms.filter((r) => examIds.has(r.exam_id)),
        attendance: db.examAttendance.filter((a) => examIds.has(a.exam_id)),
        violations: db.examViolations.filter((v) => examIds.has(v.exam_id)),
        grades: db.examGrades.filter((g) => examIds.has(g.exam_id)),
      });
    }
  );

  app.post(
    '/api/control/exams',
    requireRole(['control_room', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        subject_id: z.string().optional(),
        subject_name: z.string().min(2),
        section_id: z.string().min(1),
        grade_level: z.string().min(1),
        exam_date: z.string().min(4),
        start_time: z.string().min(3),
        duration_minutes: z.number().int().positive(),
        exam_type: z.enum(['final', 'midterm', 'monthly', 'practical']),
        max_score: z.number().positive().default(100),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الامتحان غير مكتملة' });
        return;
      }
      const db = loadDb();
      const user = req.user!;
      const secScope = getUserSectionScopeId(db, user);
      if (secScope && parsed.data.section_id !== secScope) {
        res.status(403).json({ error: 'لا يمكنك إنشاء امتحان لقسم آخر' });
        return;
      }
      const sec = db.sections.find((s) => s.id === parsed.data.section_id);
      if (!sec) {
        res.status(404).json({ error: 'القسم غير موجود' });
        return;
      }
      const examId = uid();
      const exam = {
        id: examId,
        exam_code: `EXM-${sec.code === 'american' ? 'AM' : 'PR'}-${db.exams.length + 101}`,
        subject_id: parsed.data.subject_id,
        subject_name: parsed.data.subject_name.trim(),
        section_id: sec.id,
        section_code: sec.code,
        section_name_ar: sec.name_ar,
        grade_level: parsed.data.grade_level.trim(),
        exam_date: parsed.data.exam_date,
        start_time: parsed.data.start_time,
        duration_minutes: parsed.data.duration_minutes,
        exam_type: parsed.data.exam_type,
        max_score: parsed.data.max_score,
        status: 'scheduled' as const,
        created_at: new Date().toISOString(),
      };
      db.exams.unshift(exam);
      appendAuditLog(db, user, 'control_room', 'create_exam', 'exam', examId, `إنشاء امتحان: ${exam.subject_name} (${exam.grade_level})`);
      saveDb(db);
      res.status(201).json({ exam });
    }
  );

  app.patch(
    '/api/control/exams/:id/status',
    requireRole(['control_room', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        status: z.enum(['scheduled', 'in_progress', 'completed']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'حالة الامتحان غير صالحة' });
        return;
      }
      const db = loadDb();
      const exam = db.exams.find((e) => e.id === req.params.id);
      if (!exam) {
        res.status(404).json({ error: 'الامتحان غير موجود' });
        return;
      }
      const secScope = getUserSectionScopeId(db, req.user!);
      if (secScope && exam.section_id !== secScope) {
        res.status(403).json({ error: 'الامتحان لا يتبع قسمك' });
        return;
      }
      if (exam.status === 'results_approved') {
        res.status(400).json({ error: 'النتائج معتمدة بالفعل ولا يمكن الرجوع في الحالة' });
        return;
      }
      exam.status = parsed.data.status;
      saveDb(db);
      res.json({ exam });
    }
  );

  app.post(
    '/api/control/rooms',
    requireRole(['control_room', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        exam_id: z.string().min(1),
        room_name: z.string().min(2),
        location: z.string().min(2),
        capacity: z.number().int().positive(),
        student_ids: z.array(z.string()).default([]),
        starting_seat_number: z.number().int().positive().default(1001),
        supervisor_staff_ids: z.array(z.string()).default([]),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات اللجنة غير مكتملة' });
        return;
      }
      const db = loadDb();
      const exam = db.exams.find((e) => e.id === parsed.data.exam_id);
      if (!exam) {
        res.status(404).json({ error: 'الامتحان غير موجود' });
        return;
      }
      const roomStudents = parsed.data.student_ids
        .map((sid, idx) => {
          const st = db.students.find((s) => s.id === sid);
          if (!st) return null;
          return {
            id: uid(),
            student_id: st.id,
            student_code: st.student_code,
            student_name: st.full_name,
            class_name: st.class_name || st.grade_level,
            seat_number: String(parsed.data.starting_seat_number + idx),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const supervisors = parsed.data.supervisor_staff_ids
        .map((stid) => {
          const stf = db.staff.find((s) => s.id === stid);
          if (!stf) return null;
          return {
            id: uid(),
            staff_id: stf.id,
            staff_name: stf.full_name,
            role_title: 'مراقب لجنة',
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const room = {
        id: uid(),
        exam_id: exam.id,
        room_name: parsed.data.room_name.trim(),
        location: parsed.data.location.trim(),
        capacity: parsed.data.capacity,
        students: roomStudents,
        supervisors,
      };
      db.examRooms.unshift(room);
      appendAuditLog(
        db,
        req.user!,
        'control_room',
        'create_room',
        'exam_room',
        room.id,
        `إنشاء لجنة ${room.room_name} لامتحان ${exam.subject_name} (${roomStudents.length} طالب)`
      );
      saveDb(db);
      res.status(201).json({ room });
    }
  );

  app.post(
    '/api/control/attendance',
    requireRole(['control_room', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        exam_id: z.string().min(1),
        exam_room_id: z.string().min(1),
        student_id: z.string().min(1),
        status: z.enum(['present', 'absent', 'late']),
        delay_minutes: z.number().int().min(0).default(0),
        notes: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الحضور غير صالحة' });
        return;
      }
      const db = loadDb();
      const room = db.examRooms.find((r) => r.id === parsed.data.exam_room_id);
      const student = db.students.find((s) => s.id === parsed.data.student_id);
      if (!room || !student) {
        res.status(404).json({ error: 'اللجنة أو الطالب غير موجود' });
        return;
      }
      const seat = room.students.find((s) => s.student_id === student.id)?.seat_number;
      const existing = db.examAttendance.find(
        (a) => a.exam_id === parsed.data.exam_id && a.student_id === parsed.data.student_id
      );
      const nowIso = new Date().toISOString();
      if (existing) {
        existing.status = parsed.data.status;
        existing.delay_minutes = parsed.data.delay_minutes;
        existing.notes = parsed.data.notes;
        existing.recorded_by_name = req.user!.fullName;
        existing.recorded_at = nowIso;
        saveDb(db);
        res.json({ attendance: existing });
        return;
      }
      const record = {
        id: uid(),
        exam_id: parsed.data.exam_id,
        exam_room_id: room.id,
        room_name: room.room_name,
        student_id: student.id,
        student_name: student.full_name,
        student_code: student.student_code,
        seat_number: seat,
        status: parsed.data.status,
        delay_minutes: parsed.data.delay_minutes,
        notes: parsed.data.notes,
        recorded_by_name: req.user!.fullName,
        recorded_at: nowIso,
      };
      db.examAttendance.unshift(record);
      saveDb(db);
      res.status(201).json({ attendance: record });
    }
  );

  app.post(
    '/api/control/violations',
    requireRole(['control_room', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        exam_id: z.string().min(1),
        exam_room_id: z.string().min(1),
        student_id: z.string().min(1),
        details: z.string().min(8, 'يرجى كتابة تفاصيل المخالفة الامتحانية'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات غير صالحة' });
        return;
      }
      const db = loadDb();
      const exam = db.exams.find((e) => e.id === parsed.data.exam_id);
      const room = db.examRooms.find((r) => r.id === parsed.data.exam_room_id);
      const student = db.students.find((s) => s.id === parsed.data.student_id);
      if (!exam || !room || !student) {
        res.status(404).json({ error: 'بيانات الامتحان أو اللجنة أو الطالب غير صحيحة' });
        return;
      }
      const violation = {
        id: uid(),
        exam_id: exam.id,
        exam_subject: exam.subject_name,
        exam_room_id: room.id,
        room_name: room.room_name,
        student_id: student.id,
        student_name: student.full_name,
        section_name_ar: student.section_name_ar || '',
        class_name: student.class_name || student.grade_level,
        details: parsed.data.details.trim(),
        status: 'reported' as const,
        reported_by_name: req.user!.fullName,
        created_at: new Date().toISOString(),
      };
      db.examViolations.unshift(violation);
      appendAuditLog(
        db,
        req.user!,
        'control_room',
        'log_violation',
        'exam_violation',
        violation.id,
        `تسجيل مخالفة امتحانية للطالب ${student.full_name} في ${exam.subject_name}`
      );
      saveDb(db);
      res.status(201).json({ violation });
    }
  );

  app.post(
    '/api/control/violations/:id/escalate',
    requireRole(['control_room', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const violation = db.examViolations.find((v) => v.id === req.params.id);
      if (!violation) {
        res.status(404).json({ error: 'المخالفة الامتحانية غير موجودة' });
        return;
      }
      if (violation.linked_case_id) {
        res.status(400).json({ error: 'تم ربط هذه المخالفة بنظام الإجراءات التأديبية مسبقًا' });
        return;
      }
      const student = db.students.find((s) => s.id === violation.student_id)!;
      const section = db.sections.find((s) => s.id === student.section_id)!;
      const cls = db.classes.find((c) => c.id === student.class_id)!;
      const defaultAction =
        db.disciplinaryActions.find((a) => a.code === 'written_warning') ||
        db.disciplinaryActions[0];

      const caseId = uid();
      const nowIso = new Date().toISOString();
      const caseNum = `DSC-2026-${String(db.disciplinaryCases.length + 1).padStart(3, '0')}`;

      const linkedCase: DisciplinaryCaseRecord = {
        id: caseId,
        case_number: caseNum,
        student_id: student.id,
        student_name: student.full_name,
        section_id: section.id,
        section_code: section.code,
        section_name_ar: section.name_ar,
        stage_id: student.stage_id,
        class_id: cls.id,
        class_name: cls.class_name,
        grade_level: cls.grade_level,
        incident_date: nowIso.slice(0, 10),
        incident_details: `مخالفة امتحانية محالة من الكنترول (${violation.exam_subject} - ${violation.room_name}): ${violation.details}`,
        proposed_action_id: defaultAction.id,
        proposed_action_name: defaultAction.name_ar,
        requires_escalation: defaultAction.requires_escalation,
        reported_by_staff_id: req.user!.staffId || req.user!.id,
        reported_by_name: req.user!.fullName,
        status: 'new',
        escalated_to_dalia: false,
        assigned_approver_role:
          section.code === 'american' ? 'american_director' : 'private_director',
        linked_exam_violation_id: violation.id,
        created_at: nowIso,
        updated_at: nowIso,
        approvals: [
          {
            id: uid(),
            case_id: caseId,
            actor_name: req.user!.fullName,
            actor_role: req.user!.roleNameAr,
            previous_status: null,
            new_status: 'new',
            notes: 'إحالة مخالفة امتحانية من الكنترول إلى نظام الإجراءات التأديبية',
            created_at: nowIso,
          },
        ],
      };

      db.disciplinaryCases.unshift(linkedCase);
      violation.status = 'linked_to_disciplinary';
      violation.linked_case_id = caseId;
      violation.linked_case_number = caseNum;

      appendAuditLog(
        db,
        req.user!,
        'control_room',
        'link_violation_disciplinary',
        'exam_violation',
        violation.id,
        `ربط المخالفة الامتحانية بالحالة التأديبية ${caseNum}`
      );
      saveDb(db);
      res.json({ violation, caseItem: linkedCase });
    }
  );

  app.post(
    '/api/control/grades',
    requireRole(['control_room', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        exam_id: z.string().min(1),
        entries: z.array(
          z.object({
            student_id: z.string().min(1),
            score: z.number().min(0).nullable(),
            is_absent: z.boolean().default(false),
          })
        ),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الدرجات غير صالحة' });
        return;
      }
      const db = loadDb();
      const exam = db.exams.find((e) => e.id === parsed.data.exam_id);
      if (!exam) {
        res.status(404).json({ error: 'الامتحان غير موجود' });
        return;
      }
      if (exam.status === 'results_approved') {
        res.status(400).json({ error: 'لا يمكن تعديل الدرجات بعد الاعتماد النهائي للنتائج' });
        return;
      }
      const nowIso = new Date().toISOString();
      parsed.data.entries.forEach((entry) => {
        const student = db.students.find((s) => s.id === entry.student_id);
        if (!student) return;
        const clampedScore =
          entry.is_absent || entry.score === null
            ? null
            : Math.min(exam.max_score, Math.max(0, entry.score));
        const isMissing = !entry.is_absent && clampedScore === null;
        const existing = db.examGrades.find(
          (g) => g.exam_id === exam.id && g.student_id === student.id
        );
        if (existing) {
          existing.score = clampedScore;
          existing.is_absent = entry.is_absent;
          existing.is_missing = isMissing;
          existing.updated_at = nowIso;
        } else {
          db.examGrades.push({
            id: uid(),
            exam_id: exam.id,
            exam_subject: exam.subject_name,
            exam_type: exam.exam_type,
            max_score: exam.max_score,
            student_id: student.id,
            student_code: student.student_code,
            student_name: student.full_name,
            class_name: student.class_name || student.grade_level,
            section_name_ar: student.section_name_ar,
            score: clampedScore,
            is_absent: entry.is_absent,
            is_missing: isMissing,
            is_approved: false,
            updated_at: nowIso,
          });
        }
      });
      appendAuditLog(
        db,
        req.user!,
        'control_room',
        'save_grades',
        'exam',
        exam.id,
        `رصد/تحديث ${parsed.data.entries.length} درجة لامتحان ${exam.subject_name}`
      );
      saveDb(db);
      res.json({ grades: db.examGrades.filter((g) => g.exam_id === exam.id) });
    }
  );

  app.post(
    '/api/control/exams/:id/approve-results',
    requireRole(['dr_dalia']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const user = req.user!;
      const exam = db.exams.find((e) => e.id === req.params.id);
      if (!exam) {
        res.status(404).json({ error: 'الامتحان غير موجود' });
        return;
      }
      const secScope = getUserSectionScopeId(db, user);
      if (secScope && exam.section_id !== secScope) {
        res.status(403).json({ error: 'لا يمكنك اعتماد نتائج قسم آخر' });
        return;
      }
      const examGrades = db.examGrades.filter((g) => g.exam_id === exam.id);
      if (examGrades.length === 0) {
        res.status(400).json({ error: 'لا توجد درجات مرصودة لهذا الامتحان بعد' });
        return;
      }
      const missingCount = examGrades.filter((g) => g.is_missing).length;
      if (missingCount > 0) {
        res.status(400).json({
          error: `يوجد ${missingCount} درجة ناقصة لم تُرصد بعد. يرجى استكمالها قبل الاعتماد.`,
        });
        return;
      }
      const nowIso = new Date().toISOString();
      exam.status = 'results_approved';
      exam.results_approved_by_name = user.fullName;
      exam.results_approved_at = nowIso;

      examGrades.forEach((g) => {
        g.is_approved = true;
        g.approved_by_name = user.fullName;
        g.approved_at = nowIso;
      });

      examGrades.forEach((g) => {
        const linkedParents = db.parents.filter((p) => p.student_ids.includes(g.student_id));
        linkedParents.forEach((p) => {
          db.notifications.unshift({
            id: uid(),
            parent_id: p.id,
            student_id: g.student_id,
            student_name: g.student_name,
            category: 'exam_result',
            reference_id: exam.id,
            title: `اعتماد نتيجة ${exam.subject_name}`,
            message: `تم اعتماد النتيجة النهائية لمادة ${exam.subject_name} للطالب/ة ${g.student_name}. يمكنك الاطلاع عليها من بوابة النتائج.`,
            is_read: false,
            created_at: nowIso,
          });
        });
      });

      appendAuditLog(
        db,
        user,
        'control_room',
        'approve_results',
        'exam',
        exam.id,
        `الاعتماد النهائي لنتائج امتحان ${exam.subject_name} (${examGrades.length} طالب)`
      );
      saveDb(db);
      res.json({ exam, grades: examGrades });
    }
  );

  // Parent & Student Results: ONLY returns approved grades!
  app.get('/api/parent/results', requireRole(['parent', 'student']), (req: AuthedRequest, res) => {
    const db = loadDb();
    const allowed = getAllowedStudentIdsForUser(db, req.user!)!;
    const approvedExamResults = db.examGrades.filter(
      (g) => allowed.has(g.student_id) && g.is_approved === true
    );
    const approvedTermResults = db.academicGrades.filter(
      (g) => allowed.has(g.student_id) && g.is_approved === true
    );
    res.json({ results: approvedExamResults, termResults: approvedTermResults });
  });

  // ---------------- TEACHER WORKSPACE (PDF CREATOR + GEMINI AI ASSISTANT) ----------------
  app.get('/api/teacher/workspace', requireRole(['teacher']), (req: AuthedRequest, res) => {
    const db = loadDb();
    const user = req.user!;
    const staffId = user.staffId || user.id;
    const activities = db.teacherActivities.filter((a) => a.teacher_staff_id === staffId);
    res.json({ activities });
  });

  app.post('/api/teacher/pdf', requireRole(['teacher']), (req: AuthedRequest, res) => {
    const schema = z.object({
      title: z.string().min(2, 'يرجى كتابة عنوان الملف'),
      subject_or_class: z.string().min(2, 'يرجى تحديد المادة أو الفصل'),
      content: z.string().min(10, 'يرجى كتابة محتوى الملف قبل الحفظ'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الملف غير مكتملة' });
      return;
    }
    const db = loadDb();
    const user = req.user!;
    const staffId = user.staffId || user.id;
    const staffRec = db.staff.find((s) => s.id === staffId);
    const activity = {
      id: uid(),
      teacher_staff_id: staffId,
      teacher_name: user.fullName,
      teacher_department: staffRec?.department_name_ar || user.departmentNameAr || 'قسم المعلمين',
      section_id: user.sectionId,
      section_name_ar: user.sectionNameAr,
      activity_type: 'pdf_created' as const,
      title: parsed.data.title.trim(),
      subject_or_class: parsed.data.subject_or_class.trim(),
      content_preview: parsed.data.content.trim().slice(0, 180),
      full_content: parsed.data.content.trim(),
      created_at: new Date().toISOString(),
    };
    db.teacherActivities.unshift(activity);
    appendAuditLog(
      db,
      user,
      'teacher_pdf',
      'create_pdf',
      'teacher_activity',
      activity.id,
      `إنشاء ملف PDF تعليمي: ${activity.title} (${activity.subject_or_class})`
    );
    saveDb(db);
    res.status(201).json({ activity });
  });

  app.post(
    '/api/teacher/ai-assistant',
    requireRole(['teacher']),
    async (req: AuthedRequest, res) => {
      const schema = z.object({
        prompt: z.string().min(3, 'يرجى كتابة سؤالك أو طلبك للمساعد الذكي'),
        subject_or_class: z.string().optional(),
        task_type: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'الطلب غير صالح' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({
          error: 'خدمة المساعد الذكي غير مفعلة حاليًا لعدم توفر مفتاح التشغيل على الخادم.',
        });
        return;
      }

      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const db = loadDb();
        const user = req.user!;
        const staffId = user.staffId || user.id;
        const staffRec = db.staff.find((s) => s.id === staffId);
        const dept = staffRec?.department_name_ar || user.departmentNameAr || 'General';
        const subj = parsed.data.subject_or_class?.trim() || dept;

        const systemInstruction = `أنت المساعد الذكي للمعلمين في مدارس Green Heights Egypt American Schools (GHE).
تساعد المعلم/ة في تحضير الدروس، إعداد أوراق العمل، صياغة أسئلة التقييم والاختبارات، وتبسيط المفاهيم للطلاب.
تخصص/قسم المعلم: ${dept}. المرحلة/القسم: ${user.sectionNameAr || 'المدرسة'}.
قدّم إجابات منظمة وواضحة ومناسبة للطباعة التعليمية في ملفات PDF بدون مقدمات مطولة أو تنسيقات معقدة.`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `المادة/الفصل: ${subj}\nنوع الطلب: ${parsed.data.task_type || 'مساعدة تعليمية'}\nالطلب: ${parsed.data.prompt.trim()}`,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        const reply = response.text?.trim();
        if (!reply) {
          res.status(502).json({ error: 'لم يتمكن المساعد الذكي من توليد رد مناسب، حاول مرة أخرى.' });
          return;
        }

        const activity = {
          id: uid(),
          teacher_staff_id: staffId,
          teacher_name: user.fullName,
          teacher_department: dept,
          section_id: user.sectionId,
          section_name_ar: user.sectionNameAr,
          activity_type: 'ai_assistant' as const,
          title: parsed.data.task_type ? `${parsed.data.task_type}: ${parsed.data.prompt.trim().slice(0, 45)}` : parsed.data.prompt.trim().slice(0, 60),
          subject_or_class: subj,
          content_preview: reply.slice(0, 180),
          full_content: reply,
          created_at: new Date().toISOString(),
        };
        db.teacherActivities.unshift(activity);
        appendAuditLog(
          db,
          user,
          'teacher_ai',
          'ai_assist',
          'teacher_activity',
          activity.id,
          `استخدام المساعد الذكي للمعلم في (${subj})`
        );
        saveDb(db);
        res.json({ reply, activity });
      } catch (err) {
        console.error('Gemini assistant error:', err);
        res.status(502).json({
          error: 'تعذر الاتصال بخدمة المساعد الذكي حاليًا، يرجى المحاولة بعد قليل.',
        });
      }
    }
  );

  // ---------------- SUBJECT SUPERVISOR READ-ONLY TEACHER MONITOR ----------------
  app.get(
    '/api/supervisor/teacher-activities',
    requireRole(['subject_supervisor', 'american_director', 'private_director', 'dr_dalia']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const user = req.user!;
      const secScope = getUserSectionScopeId(db, user);

      const teachers = db.staff
        .filter((s) => s.role_code === 'teacher' && (!secScope || s.section_id === secScope))
        .map((t) => {
          const acts = db.teacherActivities.filter((a) => a.teacher_staff_id === t.id);
          return {
            id: t.id,
            full_name: t.full_name,
            employee_code: t.employee_code,
            department_name_ar: t.department_name_ar || 'غير محدد',
            section_name_ar: t.section_name_ar || '',
            pdf_count: acts.filter((a) => a.activity_type === 'pdf_created').length,
            ai_count: acts.filter((a) => a.activity_type === 'ai_assistant').length,
            last_activity_at: acts[0]?.created_at || null,
          };
        });

      const activities = db.teacherActivities
        .filter((a) => !secScope || a.section_id === secScope)
        .map((a) => ({
          ...a,
          full_content: undefined, // Monitoring only: supervisor views summary/titles without entering teacher workspace
        }));

      res.json({ teachers, activities });
    }
  );

  // ---------------- SCHOOL SUPERMARKET / CANTEEN SYSTEM (SUPERMARKET STAFF ONLY) ----------------
  app.get(
    '/api/supermarket/overview',
    requireRole(['supermarket_staff']),
    (_req: AuthedRequest, res) => {
      const db = loadDb();
      const sales = db.supermarketSales;
      const todayStr = new Date().toISOString().slice(0, 10);
      const todayRevenue = Number(
        sales
          .filter((s) => s.created_at.slice(0, 10) === todayStr)
          .reduce((acc, s) => acc + s.total_amount, 0)
          .toFixed(2)
      );
      const totalRevenue = Number(sales.reduce((acc, s) => acc + s.total_amount, 0).toFixed(2));
      const lowStockCount = db.supermarketProducts.filter(
        (p) => p.is_active && p.stock <= p.min_stock
      ).length;
      const todayClosed = db.supermarketClosures.some((c) => c.closure_date === todayStr);

      res.json({
        products: db.supermarketProducts,
        sales,
        todayRevenue,
        totalRevenue,
        lowStockCount,
        todayClosed,
        closures: db.supermarketClosures.slice(0, 15),
      });
    }
  );

  app.post(
    '/api/supermarket/products',
    requireRole(['supermarket_staff']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        code: z.string().min(2),
        name_ar: z.string().min(2),
        category: z.string().min(2),
        price: z.number().positive(),
        stock: z.number().int().min(0),
        min_stock: z.number().int().min(0).default(10),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الصنف غير مكتملة' });
        return;
      }
      const db = loadDb();
      const product = {
        id: uid(),
        code: parsed.data.code.trim().toUpperCase(),
        name_ar: parsed.data.name_ar.trim(),
        category: parsed.data.category.trim(),
        price: parsed.data.price,
        stock: parsed.data.stock,
        min_stock: parsed.data.min_stock,
        is_active: true,
        updated_at: new Date().toISOString(),
      };
      db.supermarketProducts.unshift(product);
      appendAuditLog(db, req.user!, 'supermarket', 'create_product', 'supermarket_product', product.id, `إضافة صنف للسوبر ماركت: ${product.name_ar}`);
      saveDb(db);
      res.status(201).json({ product });
    }
  );

  app.patch(
    '/api/supermarket/products/:id',
    requireRole(['supermarket_staff']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        price: z.number().positive().optional(),
        stock: z.number().int().min(0).optional(),
        min_stock: z.number().int().min(0).optional(),
        is_active: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات تعديل الصنف غير صالحة' });
        return;
      }
      const db = loadDb();
      const prod = db.supermarketProducts.find((p) => p.id === req.params.id);
      if (!prod) {
        res.status(404).json({ error: 'الصنف غير موجود' });
        return;
      }
      Object.assign(prod, parsed.data, { updated_at: new Date().toISOString() });
      appendAuditLog(db, req.user!, 'supermarket', 'update_product', 'supermarket_product', prod.id, `تحديث صنف السوبر ماركت: ${prod.name_ar} (الرصيد: ${prod.stock})`);
      saveDb(db);
      res.json({ product: prod });
    }
  );

  app.post(
    '/api/supermarket/sales',
    requireRole(['supermarket_staff']),
    (req: AuthedRequest, res) => {
      const schema = z.object({
        buyer_type: z.enum(['student', 'staff', 'cash']),
        buyer_id: z.string().optional(),
        buyer_name: z.string().optional(),
        payment_method: z.enum(['cash', 'card', 'student_account']).default('cash'),
        items: z
          .array(
            z.object({
              product_id: z.string().min(1),
              quantity: z.number().int().positive(),
            })
          )
          .min(1, 'يرجى إضافة صنف واحد على الأقل للفاتورة'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'بيانات الفاتورة غير مكتملة' });
        return;
      }

      const db = loadDb();
      const user = req.user!;
      const resolvedItems: {
        product_id: string;
        product_name: string;
        quantity: number;
        unit_price: number;
        line_total: number;
      }[] = [];

      for (const reqItem of parsed.data.items) {
        const prod = db.supermarketProducts.find((p) => p.id === reqItem.product_id && p.is_active);
        if (!prod) {
          res.status(404).json({ error: 'أحد الأصناف المختارة غير متوفر' });
          return;
        }
        if (prod.stock < reqItem.quantity) {
          res.status(400).json({ error: `الكمية المتاحة من (${prod.name_ar}) هي ${prod.stock} فقط` });
          return;
        }
        resolvedItems.push({
          product_id: prod.id,
          product_name: prod.name_ar,
          quantity: reqItem.quantity,
          unit_price: prod.price,
          line_total: Number((prod.price * reqItem.quantity).toFixed(2)),
        });
      }

      // Deduct stock atomically after validation
      const nowIso = new Date().toISOString();
      for (const item of resolvedItems) {
        const prod = db.supermarketProducts.find((p) => p.id === item.product_id)!;
        prod.stock -= item.quantity;
        prod.updated_at = nowIso;
      }

      let buyerName = parsed.data.buyer_name?.trim() || 'عميل نقدي';
      let sectionId: string | undefined;
      let sectionNameAr: string | undefined;

      if (parsed.data.buyer_type === 'student' && parsed.data.buyer_id) {
        const st = db.students.find((s) => s.id === parsed.data.buyer_id);
        if (st) {
          buyerName = `${st.full_name} (${st.class_name || st.grade_level})`;
          sectionId = st.section_id;
          sectionNameAr = st.section_name_ar;
        }
      } else if (parsed.data.buyer_type === 'staff' && parsed.data.buyer_id) {
        const stf = db.staff.find((s) => s.id === parsed.data.buyer_id);
        if (stf) {
          buyerName = stf.full_name;
          sectionId = stf.section_id;
          sectionNameAr = stf.section_name_ar;
        }
      }

      const totalAmount = Number(
        resolvedItems.reduce((sum, x) => sum + x.line_total, 0).toFixed(2)
      );
      const sale = {
        id: uid(),
        receipt_number: `POS-2026-${String(db.supermarketSales.length + 1).padStart(4, '0')}`,
        buyer_type: parsed.data.buyer_type,
        buyer_id: parsed.data.buyer_id,
        buyer_name: buyerName,
        section_id: sectionId,
        section_name_ar: sectionNameAr,
        items: resolvedItems,
        total_amount: totalAmount,
        payment_method: parsed.data.payment_method,
        cashier_name: user.fullName,
        created_at: nowIso,
      };
      db.supermarketSales.unshift(sale);
      appendAuditLog(
        db,
        user,
        'supermarket',
        'complete_sale',
        'supermarket_sale',
        sale.id,
        `إتمام فاتورة سوبر ماركت رقم ${sale.receipt_number} بمبلغ ${totalAmount} ج.م (${buyerName})`
      );
      saveDb(db);
      res.status(201).json({ sale });
    }
  );

  app.post(
    '/api/supermarket/close-day',
    requireRole(['supermarket_staff']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const user = req.user!;
      const nowIso = new Date().toISOString();
      const todayStr = nowIso.slice(0, 10);
      const todaySales = db.supermarketSales.filter((s) => s.created_at.slice(0, 10) === todayStr);

      const totalProfit = Number(
        todaySales.reduce((acc, s) => acc + s.total_amount, 0).toFixed(2)
      );
      const cashTotal = Number(
        todaySales
          .filter((s) => s.payment_method === 'cash')
          .reduce((acc, s) => acc + s.total_amount, 0)
          .toFixed(2)
      );
      const cardTotal = Number(
        todaySales
          .filter((s) => s.payment_method === 'card')
          .reduce((acc, s) => acc + s.total_amount, 0)
          .toFixed(2)
      );
      const studentAccountTotal = Number(
        todaySales
          .filter((s) => s.payment_method === 'student_account')
          .reduce((acc, s) => acc + s.total_amount, 0)
          .toFixed(2)
      );

      const existingIdx = db.supermarketClosures.findIndex((c) => c.closure_date === todayStr);
      const closure = {
        id: existingIdx >= 0 ? db.supermarketClosures[existingIdx].id : uid(),
        closure_date: todayStr,
        total_profit: totalProfit,
        sales_count: todaySales.length,
        cash_total: cashTotal,
        card_total: cardTotal,
        student_account_total: studentAccountTotal,
        closed_by_name: user.fullName,
        closed_at: nowIso,
      };
      if (existingIdx >= 0) {
        db.supermarketClosures[existingIdx] = closure;
      } else {
        db.supermarketClosures.unshift(closure);
      }

      // Immediately deliver end-of-day profit report notification to Dr. Dalia
      db.notifications.unshift({
        id: uid(),
        parent_id: '',
        student_id: '',
        recipient_role: 'dr_dalia',
        category: 'supermarket_profit',
        reference_id: closure.id,
        title: `تقرير أرباح السوبر ماركت اليومية (${todayStr})`,
        message: `إجمالي أرباح السوبر ماركت اليوم: ${totalProfit.toLocaleString('en-US')} ج.م من ${todaySales.length} فاتورة (نقدي: ${cashTotal} · بطاقة: ${cardTotal} · حساب طالب: ${studentAccountTotal}) — أُرسل بواسطة ${user.fullName}.`,
        is_read: false,
        created_at: nowIso,
      });

      appendAuditLog(
        db,
        user,
        'supermarket',
        'close_day_profits',
        'supermarket_closure',
        closure.id,
        `إغلاق يومية السوبر ماركت (${todayStr}) وإرسال أرباح بقيمة ${totalProfit} ج.م إلى د. داليا`
      );
      saveDb(db);
      res.json({ closure, closures: db.supermarketClosures.slice(0, 15) });
    }
  );

  // ---------------- AUDIT LOGS & ADMIN ----------------
  app.get(
    '/api/audit-logs',
    requireRole(['dr_dalia', 'american_director', 'private_director']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      const user = req.user!;
      let logs = db.auditLogs;
      if (isSectionDirector(user)) {
        // Section directors see general & section activity logs, never raw specialist confidential reads from other sections
        logs = logs.filter((l) => l.module !== 'specialist' || l.action === 'share_admin_summary');
      }
      res.json({ logs: logs.slice(0, 200) });
    }
  );

  app.post(
    '/api/admin/switch-to-production',
    requireRole(['dr_dalia']),
    (req: AuthedRequest, res) => {
      const db = loadDb();
      clearStagingDataForProduction(db, req.user!);
      res.json({ ok: true, appMode: db.appMode });
    }
  );

  // ---------------- VITE / STATIC SERVING ----------------
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      try {
        const htmlPath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(htmlPath, 'utf8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GHE School Portal server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
