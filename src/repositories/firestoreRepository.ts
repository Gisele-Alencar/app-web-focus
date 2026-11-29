import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { sanitizeGithubRepoUrl, sanitizeSafeHttpsUrl } from '../lib/security';
import {
  generateSafeId,
  sanitizeSlug,
  sanitizeUsername,
  type ActivityEvent,
  type AnalysisReport,
  type AuditLog,
  type Badge,
  type Category,
  type Mission,
  type Project,
  type PublicTechProfile,
  type Submission,
  type TechnologyItem,
  type UserAccount,
  type UserAchievement,
  type UserSkill,
  type XpHistoryEntry,
} from '../types/domain';
import type { FocusDataRepository } from './contracts';
import {
  DEMO_BADGES,
  DEMO_CATEGORIES,
  DEMO_COMMUNITY_PROFILES,
  DEMO_MISSIONS,
  DEMO_PROJECTS,
  DEMO_TECHNOLOGIES,
} from './seedData';

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return new Date().toISOString();
}

function mapDocTimestamps<T extends object>(data: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...data };
  if ('createdAt' in out) out.createdAt = toIsoString(out.createdAt);
  if ('updatedAt' in out) out.updatedAt = toIsoString(out.updatedAt);
  if ('unlockedAt' in out) out.unlockedAt = toIsoString(out.unlockedAt);
  return out as unknown as T;
}

export const firestoreRepository: FocusDataRepository = {
  async checkIsAdminDocument(uid: string): Promise<boolean> {
    const path = `admins/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'admins', uid));
      return snap.exists();
    } catch {
      return false;
    }
  },

  async getUserAccount(uid: string): Promise<UserAccount | null> {
    const path = `users/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (!snap.exists()) return null;
      return mapDocTimestamps<UserAccount>(snap.data());
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async getPublicProfile(uid: string): Promise<PublicTechProfile | null> {
    const path = `publicProfiles/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'publicProfiles', uid));
      if (!snap.exists()) return null;
      return mapDocTimestamps<PublicTechProfile>(snap.data());
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async getPublicProfileByUsername(username: string): Promise<PublicTechProfile | null> {
    const clean = username.trim().toLowerCase();
    const path = 'publicProfiles';
    try {
      const q = query(
        collection(db, path),
        where('isPublic', '==', true),
        where('username', '==', clean)
      );
      const snap = await getDocs(q);
      if (snap.empty) return null;
      return mapDocTimestamps<PublicTechProfile>(snap.docs[0].data());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async listPublicProfiles(includePrivateForAdmin = false): Promise<PublicTechProfile[]> {
    const path = 'publicProfiles';
    try {
      const q = includePrivateForAdmin
        ? collection(db, path)
        : query(collection(db, path), where('isPublic', '==', true));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapDocTimestamps<PublicTechProfile>(d.data()))
        .sort((a, b) => b.xp - a.xp);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async listAllUserAccountsForAdmin(): Promise<UserAccount[]> {
    const path = 'users';
    try {
      const snap = await getDocs(collection(db, path));
      return snap.docs
        .map((d) => mapDocTimestamps<UserAccount>(d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async ensureUserRecords({ uid, email, emailVerified, displayName, photoUrl, isAdmin }) {
    const safeName = (displayName || email.split('@')[0] || 'Membro Focus').trim().slice(0, 100);
    const normalizedName = safeName.length >= 2 ? safeName : `${safeName} Dev`;
    const baseUsername = sanitizeUsername(email.split('@')[0] || normalizedName);

    let account = await this.getUserAccount(uid);
    let profile = await this.getPublicProfile(uid);

    if (!account) {
      const userPath = `users/${uid}`;
      try {
        await setDoc(doc(db, 'users', uid), {
          uid,
          email: email.slice(0, 254),
          emailVerified: Boolean(emailVerified),
          role: isAdmin ? 'admin' : 'member',
          displayName: normalizedName,
          username: baseUsername,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        account = await this.getUserAccount(uid);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }
    }

    if (!profile) {
      const profilePath = `publicProfiles/${uid}`;
      try {
        await setDoc(doc(db, 'publicProfiles', uid), {
          uid,
          displayName: account?.displayName || normalizedName,
          username: account?.username || baseUsername,
          photoUrl: sanitizeSafeHttpsUrl(photoUrl, { allowRelativeAssets: true, maxLength: 500 }) || '',
          bio: isAdmin
            ? 'Coordenação técnica e curadoria de projetos da Focus Comunidade Tech.'
            : 'Membro da Focus Comunidade Tech em evolução prática contínua.',
          interests: isAdmin
            ? ['Arquitetura', 'Curadoria Técnica', 'Cloud & DevOps']
            : ['Front-end Development', 'Back-end Development'],
          role: isAdmin ? 'admin' : 'member',
          xp: 0,
          level: 1,
          completedProjectsCount: 0,
          inProgressProjectsCount: 0,
          detectedTechnologies: [],
          demonstratedSkills: [],
          badges: [],
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        profile = await this.getPublicProfile(uid);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, profilePath);
      }
    }

    if (!account || !profile) {
      throw new Error('Não foi possível sincronizar seu perfil na base de dados.');
    }

    return { account, profile };
  },

  async updateOwnTechProfile(uid, patch) {
    const profilePath = `publicProfiles/${uid}`;
    const userPath = `users/${uid}`;
    const cleanUsername = sanitizeUsername(patch.username);
    const cleanName = patch.displayName.trim().slice(0, 100);
    const cleanInterests = patch.interests
      .map((s) => s.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 8);

    try {
      await updateDoc(doc(db, 'publicProfiles', uid), {
        displayName: cleanName.length >= 2 ? cleanName : 'Membro Focus',
        username: cleanUsername,
        photoUrl: sanitizeSafeHttpsUrl(patch.photoUrl, { allowRelativeAssets: true, maxLength: 500 }) || '',
        bio: patch.bio.trim().slice(0, 500),
        interests: cleanInterests,
        isPublic: Boolean(patch.isPublic),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, profilePath);
    }

    try {
      await updateDoc(doc(db, 'users', uid), {
        displayName: cleanName.length >= 2 ? cleanName : 'Membro Focus',
        username: cleanUsername,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }

    const updated = await this.getPublicProfile(uid);
    if (!updated) throw new Error('Perfil atualizado não encontrado.');
    return updated;
  },

  async listCategories(includeInactiveForAdmin = false): Promise<Category[]> {
    const path = 'categories';
    try {
      const q = includeInactiveForAdmin
        ? collection(db, path)
        : query(collection(db, path), where('active', '==', true));
      const snap = await getDocs(q);
      const items = snap.docs
        .map((d) => mapDocTimestamps<Category>(d.data()))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      if (items.length === 0 && !includeInactiveForAdmin) {
        return DEMO_CATEGORIES.map((c) => ({
          ...c,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })) as Category[];
      }
      return items;
    } catch (error) {
      if (!includeInactiveForAdmin) {
        return DEMO_CATEGORIES.map((c) => ({
          ...c,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })) as Category[];
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveCategory(category, isNew) {
    const path = `categories/${category.id}`;
    try {
      if (isNew) {
        await setDoc(doc(db, 'categories', category.id), {
          ...category,
          name: category.name.trim().slice(0, 80),
          slug: category.slug.trim().toLowerCase().slice(0, 80),
          description: category.description.trim().slice(0, 300),
          areaCode: category.areaCode.trim().toUpperCase().slice(0, 40),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'categories', category.id), {
          name: category.name.trim().slice(0, 80),
          slug: category.slug.trim().toLowerCase().slice(0, 80),
          description: category.description.trim().slice(0, 300),
          areaCode: category.areaCode.trim().toUpperCase().slice(0, 40),
          sortOrder: category.sortOrder,
          active: Boolean(category.active),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async deleteCategory(categoryId: string) {
    const path = `categories/${categoryId}`;
    try {
      await deleteDoc(doc(db, 'categories', categoryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async listTechnologies(includeInactiveForAdmin = false): Promise<TechnologyItem[]> {
    const path = 'technologies';
    try {
      const q = includeInactiveForAdmin
        ? collection(db, path)
        : query(collection(db, path), where('active', '==', true));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapDocTimestamps<TechnologyItem>(d.data()))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveTechnology(technology, isNew) {
    const path = `technologies/${technology.id}`;
    try {
      if (isNew) {
        await setDoc(doc(db, 'technologies', technology.id), {
          ...technology,
          name: technology.name.trim().slice(0, 80),
          category: technology.category.trim().slice(0, 64),
          active: Boolean(technology.active),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'technologies', technology.id), {
          name: technology.name.trim().slice(0, 80),
          category: technology.category.trim().slice(0, 64),
          type: technology.type,
          active: Boolean(technology.active),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async deleteTechnology(technologyId: string) {
    const path = `technologies/${technologyId}`;
    try {
      await deleteDoc(doc(db, 'technologies', technologyId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async listProjects(includeUnpublishedForAdmin = false): Promise<Project[]> {
    const path = 'projects';
    try {
      const q = includeUnpublishedForAdmin
        ? collection(db, path)
        : query(collection(db, path), where('status', '==', 'published'));
      const snap = await getDocs(q);
      const items = snap.docs
        .map((d) => mapDocTimestamps<Project>(d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (items.length === 0 && !includeUnpublishedForAdmin) {
        return DEMO_PROJECTS.map((p) => ({
          ...p,
          createdBy: 'system-curation',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })) as Project[];
      }
      return items;
    } catch (error) {
      if (!includeUnpublishedForAdmin) {
        return DEMO_PROJECTS.map((p) => ({
          ...p,
          createdBy: 'system-curation',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        })) as Project[];
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveProject(project, isNew) {
    const path = `projects/${project.id}`;
    const cleanList = (items: string[], max: number) =>
      items.map((x) => x.trim().slice(0, 220)).filter(Boolean).slice(0, max);

    try {
      if (isNew) {
        await setDoc(doc(db, 'projects', project.id), {
          ...project,
          title: project.title.trim().slice(0, 120),
          description: project.description.trim().slice(0, 2000),
          categoryName: project.categoryName.trim().slice(0, 80),
          suggestedTechnologies: cleanList(project.suggestedTechnologies, 15),
          objectives: cleanList(project.objectives, 12),
          requirements: cleanList(project.requirements, 15),
          executionSteps: cleanList(project.executionSteps, 15),
          evaluationCriteria: cleanList(project.evaluationCriteria, 12),
          deadline: (project.deadline || '').trim().slice(0, 32),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'projects', project.id), {
          title: project.title.trim().slice(0, 120),
          description: project.description.trim().slice(0, 2000),
          categoryId: project.categoryId,
          categoryName: project.categoryName.trim().slice(0, 80),
          difficulty: project.difficulty,
          xpReward: project.xpReward,
          suggestedTechnologies: cleanList(project.suggestedTechnologies, 15),
          objectives: cleanList(project.objectives, 12),
          requirements: cleanList(project.requirements, 15),
          executionSteps: cleanList(project.executionSteps, 15),
          evaluationCriteria: cleanList(project.evaluationCriteria, 12),
          deadline: (project.deadline || '').trim().slice(0, 32),
          status: project.status,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async deleteProject(projectId: string) {
    const path = `projects/${projectId}`;
    try {
      await deleteDoc(doc(db, 'projects', projectId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async listUserSubmissions(uid: string): Promise<Submission[]> {
    const path = 'submissions';
    try {
      const q = query(collection(db, path), where('userId', '==', uid));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapDocTimestamps<Submission>(d.data()))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async listApprovedSubmissionsByUser(uid: string): Promise<Submission[]> {
    const path = 'submissions';
    try {
      const q = query(
        collection(db, path),
        where('userId', '==', uid),
        where('status', '==', 'approved')
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapDocTimestamps<Submission>(d.data()))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async listAllSubmissionsForAdmin(): Promise<Submission[]> {
    const path = 'submissions';
    try {
      const snap = await getDocs(collection(db, path));
      return snap.docs
        .map((d) => mapDocTimestamps<Submission>(d.data()))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async createSubmission(submission) {
    const path = `submissions/${submission.id}`;
    try {
      const safeGithub = submission.githubUrl.trim()
        ? sanitizeGithubRepoUrl(submission.githubUrl) || ''
        : '';
      const safeEvidence = submission.evidenceUrls
        .map((u) => sanitizeSafeHttpsUrl(u, { maxLength: 300 }))
        .filter((u): u is string => Boolean(u))
        .slice(0, 10);

      await setDoc(doc(db, 'submissions', submission.id), {
        ...submission,
        githubUrl: safeGithub,
        solutionDescription: submission.solutionDescription.trim().slice(0, 3000),
        technologiesUsed: submission.technologiesUsed.map((t) => t.trim().slice(0, 60)).filter(Boolean).slice(0, 20),
        evidenceUrls: safeEvidence,
        latestReportId: submission.latestReportId || '',
        reviewerNotes: '',
        reviewedBy: '',
        xpAwarded: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async updateMemberSubmission(submissionId, patch) {
    const path = `submissions/${submissionId}`;
    try {
      const safeGithub = patch.githubUrl.trim()
        ? sanitizeGithubRepoUrl(patch.githubUrl) || ''
        : '';
      const safeEvidence = patch.evidenceUrls
        .map((u) => sanitizeSafeHttpsUrl(u, { maxLength: 300 }))
        .filter((u): u is string => Boolean(u))
        .slice(0, 10);

      await updateDoc(doc(db, 'submissions', submissionId), {
        status: patch.status,
        githubUrl: safeGithub,
        solutionDescription: patch.solutionDescription.trim().slice(0, 3000),
        technologiesUsed: patch.technologiesUsed.map((t) => t.trim().slice(0, 60)).filter(Boolean).slice(0, 20),
        evidenceUrls: safeEvidence,
        latestReportId: patch.latestReportId.slice(0, 64),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async adminReviewSubmission({ submission, status, reviewerNotes, reviewerUid, xpAwarded, latestReportId }) {
    const path = `submissions/${submission.id}`;
    try {
      await updateDoc(doc(db, 'submissions', submission.id), {
        status,
        reviewerNotes: reviewerNotes.trim().slice(0, 1500),
        reviewedBy: reviewerUid,
        xpAwarded: typeof xpAwarded === 'number' ? xpAwarded : submission.xpAwarded,
        latestReportId: latestReportId ?? submission.latestReportId,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async adminApproveSubmissionAtomic({
    submission,
    reviewerUid,
    reviewerNotes,
    xpAwarded,
    xpReason,
    newTotalXp,
    newLevel,
    mergedTechnologies,
    mergedSkills,
    newlyUnlockedBadges,
    allBadges,
    verifiedTechnologies,
  }) {
    const subRef = doc(db, 'submissions', submission.id);
    const profileRef = doc(db, 'publicProfiles', submission.userId);
    const xpLedgerId = `xp_${submission.id}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    const xpLedgerRef = doc(db, 'xp_history', xpLedgerId);

    // Prepare deterministic refs for badges & demonstrated skills (max 10 skills per tx)
    const badgeEntries = newlyUnlockedBadges.slice(0, 10).map((badgeId) => {
      const recordId = `${submission.userId}_${badgeId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      return { badgeId, recordId, ref: doc(db, 'user_achievements', recordId) };
    });

    const skillEntries = Array.from(new Set(verifiedTechnologies))
      .filter(Boolean)
      .slice(0, 10)
      .map((techName) => {
        const techSlug = sanitizeSlug(techName) || 'tech';
        const techId = `tech-${techSlug}`.slice(0, 64);
        const skillId = `${submission.userId}_${techSlug}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
        return { techName: techName.slice(0, 80), techId, skillId, ref: doc(db, 'user_skills', skillId) };
      });

    try {
      await runTransaction(db, async (tx) => {
        // Phase 1: ALL reads before any writes (Firestore transaction invariant)
        const [subSnap, profileSnap, xpSnap] = await Promise.all([
          tx.get(subRef),
          tx.get(profileRef),
          tx.get(xpLedgerRef),
        ]);

        if (!subSnap.exists()) {
          throw new Error('Submissão não encontrada para aprovação.');
        }

        const currentSub = subSnap.data() as Record<string, unknown>;
        if (currentSub.status === 'approved' || xpSnap.exists()) {
          throw new Error(
            'Esta submissão já foi aprovada e teve o XP contabilizado anteriormente (proteção contra duplicidade).'
          );
        }

        if (!profileSnap.exists()) {
          throw new Error('Perfil Tech ID do membro não encontrado para atualização de recompensas.');
        }

        const existingBadgeSnaps = await Promise.all(badgeEntries.map((b) => tx.get(b.ref)));
        const existingProfile = profileSnap.data() as Record<string, unknown>;
        const currentCompleted =
          typeof existingProfile.completedProjectsCount === 'number'
            ? existingProfile.completedProjectsCount
            : 0;

        // Phase 2: Atomic writes
        tx.update(subRef, {
          status: 'approved',
          reviewerNotes: reviewerNotes.trim().slice(0, 1500),
          reviewedBy: reviewerUid,
          xpAwarded: Math.min(5000, Math.max(1, Math.floor(xpAwarded))),
          updatedAt: serverTimestamp(),
        });

        tx.update(profileRef, {
          xp: Math.min(1_000_000, Math.max(0, Math.floor(newTotalXp))),
          level: Math.min(100, Math.max(1, Math.floor(newLevel))),
          completedProjectsCount: currentCompleted + 1,
          detectedTechnologies: mergedTechnologies.slice(0, 40),
          demonstratedSkills: mergedSkills.slice(0, 40),
          badges: allBadges.slice(0, 30),
          updatedAt: serverTimestamp(),
        });

        tx.set(xpLedgerRef, {
          id: xpLedgerId,
          userId: submission.userId,
          amount: Math.min(5000, Math.max(1, Math.floor(xpAwarded))),
          reason: xpReason.trim().slice(0, 240) || `Aprovação do projeto ${submission.projectTitle}`,
          referenceId: submission.id,
          createdAt: serverTimestamp(),
        });

        badgeEntries.forEach((entry, idx) => {
          if (!existingBadgeSnaps[idx]?.exists()) {
            tx.set(entry.ref, {
              id: entry.recordId,
              userId: submission.userId,
              achievementId: entry.badgeId,
              unlockedAt: serverTimestamp(),
            });
          }
        });

        skillEntries.forEach((entry) => {
          tx.set(entry.ref, {
            id: entry.skillId,
            userId: submission.userId,
            technologyId: entry.techId,
            technologyName: entry.techName,
            status: 'demonstrated',
            evidence: `Validado via projeto aprovado: ${submission.projectTitle}`.slice(0, 300),
            updatedAt: serverTimestamp(),
          });
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('duplicidade')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, `submissions/${submission.id}`);
    }
  },

  async listUserReports(uid: string): Promise<AnalysisReport[]> {
    const path = 'analysisReports';
    try {
      const q = query(collection(db, path), where('userId', '==', uid));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapDocTimestamps<AnalysisReport>(d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async listAllReportsForAdmin(): Promise<AnalysisReport[]> {
    const path = 'analysisReports';
    try {
      const snap = await getDocs(collection(db, path));
      return snap.docs
        .map((d) => mapDocTimestamps<AnalysisReport>(d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveAnalysisReport(report) {
    const path = `analysisReports/${report.id}`;
    try {
      await setDoc(doc(db, 'analysisReports', report.id), {
        ...report,
        projectTitle: (report.projectTitle || report.repositoryFullName).slice(0, 120),
        isPrivateRepo: Boolean(report.isPrivateRepo),
        frontendTechnologies: (report.frontendTechnologies || []).slice(0, 20),
        backendTechnologies: (report.backendTechnologies || []).slice(0, 20),
        dataAnalyticsTechnologies: (report.dataAnalyticsTechnologies || []).slice(0, 20),
        cybersecurityTechnologies: (report.cybersecurityTechnologies || []).slice(0, 20),
        analyzedFiles: (report.analyzedFiles || []).slice(0, 40),
        requirementsMet: (report.requirementsMet || []).slice(0, 20),
        requirementsMissing: (report.requirementsMissing || []).slice(0, 20),
        humanReviewPoints: (report.humanReviewPoints || []).slice(0, 20),
        declaredTechnologies: (report.declaredTechnologies || []).slice(0, 20),
        analysisStatus: report.analysisStatus || 'completed',
        secretsRedactedCount: Math.max(0, Math.min(1000, report.secretsRedactedCount || 0)),
        errorMessage: (report.errorMessage || '').slice(0, 400),
        codeExecuted: false,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async createProcessingAnalysisReport({
    id,
    submissionId,
    projectId,
    projectTitle,
    userId,
    githubUrl,
  }) {
    const path = `analysisReports/${id}`;
    const cleanUrl = githubUrl.trim().slice(0, 300);
    const repoMatch = cleanUrl.match(/github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/i);
    const repoName = (repoMatch?.[1] || 'github/repositorio').slice(0, 160);
    try {
      await setDoc(doc(db, 'analysisReports', id), {
        id,
        submissionId,
        projectId,
        projectTitle: (projectTitle || repoName).slice(0, 120),
        userId,
        repositoryFullName: repoName,
        repositoryUrl: cleanUrl.length >= 15 ? cleanUrl : 'https://github.com/pending/repo',
        defaultBranch: 'main',
        isPrivateRepo: false,
        analyzerVersion: '2.0.0-py-static',
        languages: [],
        frameworks: [],
        libraries: [],
        tools: [],
        infrastructure: [],
        frontendTechnologies: [],
        backendTechnologies: [],
        dataAnalyticsTechnologies: [],
        cybersecurityTechnologies: [],
        configFiles: [],
        analyzedFiles: [],
        dependencies: [],
        readmePresent: false,
        readmeLength: 0,
        readmeSections: [],
        detectedTechnologies: [],
        demonstratedSkills: [],
        evidenceSummary: [],
        requirementsMet: [],
        requirementsMissing: [],
        humanReviewPoints: [],
        declaredTechnologies: [],
        analysisStatus: 'processing',
        secretsRedactedCount: 0,
        errorMessage: '',
        filesScanned: 0,
        codeExecuted: false,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async finalizeAnalysisReportAtomic({
    reportId,
    submissionId,
    userId,
    projectTitle,
    githubUrl,
    updateSubmissionFields,
    reportData,
    failedErrorMessage,
    syncInDevelopmentSkills = true,
  }) {
    const reportRef = doc(db, 'analysisReports', reportId);
    const subRef = doc(db, 'submissions', submissionId);

    const detectedTechs = (reportData?.detectedTechnologies || []).slice(0, 8);
    const skillCandidates =
      syncInDevelopmentSkills && reportData && !failedErrorMessage
        ? Array.from(new Set(detectedTechs))
            .map((techName) => {
              const slug = sanitizeSlug(techName);
              if (!slug) return null;
              const skillId = `${userId}_${slug}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
              return {
                techName: techName.slice(0, 80),
                techId: `tech-${slug}`.slice(0, 64),
                skillId,
                ref: doc(db, 'user_skills', skillId),
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)
        : [];

    try {
      await runTransaction(db, async (tx) => {
        // Phase 1: All reads first
        const [reportSnap, subSnap, ...skillSnaps] = await Promise.all([
          tx.get(reportRef),
          tx.get(subRef),
          ...skillCandidates.map((s) => tx.get(s.ref)),
        ]);

        if (!reportSnap.exists()) {
          throw new Error('Registro de processamento da análise não encontrado.');
        }

        // Phase 2: Atomic writes
        if (failedErrorMessage || !reportData) {
          tx.update(reportRef, {
            analysisStatus: 'failed',
            errorMessage: (failedErrorMessage || 'Falha durante a análise estática.').slice(0, 400),
            humanReviewPoints: [
              'A análise automatizada falhou — verifique a URL, permissões do repositório e tente reprocessar.',
            ],
            codeExecuted: false,
          });
          return;
        }

        tx.update(reportRef, {
          projectTitle: (reportData.projectTitle || projectTitle).slice(0, 120),
          repositoryFullName: reportData.repositoryFullName.slice(0, 160),
          repositoryUrl: reportData.repositoryUrl.slice(0, 300),
          defaultBranch: reportData.defaultBranch.slice(0, 80),
          isPrivateRepo: Boolean(reportData.isPrivateRepo),
          analyzerVersion: reportData.analyzerVersion.slice(0, 32),
          languages: reportData.languages.slice(0, 20),
          frameworks: reportData.frameworks.slice(0, 20),
          libraries: reportData.libraries.slice(0, 30),
          tools: reportData.tools.slice(0, 20),
          infrastructure: reportData.infrastructure.slice(0, 20),
          frontendTechnologies: (reportData.frontendTechnologies || []).slice(0, 20),
          backendTechnologies: (reportData.backendTechnologies || []).slice(0, 20),
          dataAnalyticsTechnologies: (reportData.dataAnalyticsTechnologies || []).slice(0, 20),
          cybersecurityTechnologies: (reportData.cybersecurityTechnologies || []).slice(0, 20),
          configFiles: reportData.configFiles.slice(0, 30),
          analyzedFiles: (reportData.analyzedFiles || []).slice(0, 40),
          dependencies: reportData.dependencies.slice(0, 40),
          readmePresent: Boolean(reportData.readmePresent),
          readmeLength: Math.max(0, Math.min(500000, reportData.readmeLength || 0)),
          readmeSections: reportData.readmeSections.slice(0, 20),
          detectedTechnologies: reportData.detectedTechnologies.slice(0, 40),
          demonstratedSkills: reportData.demonstratedSkills.slice(0, 30),
          evidenceSummary: reportData.evidenceSummary.slice(0, 25),
          requirementsMet: (reportData.requirementsMet || []).slice(0, 20),
          requirementsMissing: (reportData.requirementsMissing || []).slice(0, 20),
          humanReviewPoints: (reportData.humanReviewPoints || []).slice(0, 20),
          declaredTechnologies: (reportData.declaredTechnologies || []).slice(0, 20),
          analysisStatus: reportData.analysisStatus || 'completed',
          secretsRedactedCount: Math.max(0, Math.min(1000, reportData.secretsRedactedCount || 0)),
          errorMessage: '',
          filesScanned: Math.max(0, Math.min(100000, reportData.filesScanned || 0)),
          codeExecuted: false,
        });

        // Update linked submission atomically when allowed (not locked)
        if (subSnap.exists() && updateSubmissionFields) {
          const existingSub = subSnap.data() as Record<string, unknown>;
          if (
            existingSub.status === 'in_progress' ||
            existingSub.status === 'needs_changes' ||
            existingSub.status === 'pending_review'
          ) {
            tx.update(subRef, {
              status:
                updateSubmissionFields.status === 'needs_changes'
                  ? 'in_progress'
                  : updateSubmissionFields.status,
              githubUrl: githubUrl.trim().slice(0, 300),
              solutionDescription: updateSubmissionFields.solutionDescription.trim().slice(0, 3000),
              technologiesUsed: updateSubmissionFields.technologiesUsed
                .map((t) => t.trim().slice(0, 60))
                .filter(Boolean)
                .slice(0, 20),
              evidenceUrls: updateSubmissionFields.evidenceUrls
                .map((u) => u.trim().slice(0, 300))
                .filter(Boolean)
                .slice(0, 10),
              latestReportId: reportId,
              updatedAt: serverTimestamp(),
            });
          }
        }

        // Deduplicated user_skills sync: register detected techs as in_development unless already demonstrated
        skillCandidates.forEach((cand, idx) => {
          const existingSnap = skillSnaps[idx];
          if (existingSnap?.exists()) {
            const existingData = existingSnap.data() as Record<string, unknown>;
            if (existingData.status === 'demonstrated') {
              return; // Preserve admin-verified demonstrated status
            }
          }
          tx.set(cand.ref, {
            id: cand.skillId,
            userId,
            technologyId: cand.techId,
            technologyName: cand.techName,
            status: 'in_development',
            evidence: `Detectada pelo Tech Analyzer em ${reportData.repositoryFullName}`.slice(0, 300),
            updatedAt: serverTimestamp(),
          });
        });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `analysisReports/${reportId}`);
    }
  },

  async listUserSkills(uid: string): Promise<UserSkill[]> {
    const path = 'user_skills';
    try {
      const q = query(collection(db, path), where('userId', '==', uid));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapDocTimestamps<UserSkill>(d.data()))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async upsertUserSkill(skill) {
    const path = `user_skills/${skill.id}`;
    try {
      await setDoc(doc(db, 'user_skills', skill.id), {
        id: skill.id,
        userId: skill.userId,
        technologyId: skill.technologyId.slice(0, 64),
        technologyName: skill.technologyName.trim().slice(0, 80),
        status: skill.status,
        evidence: skill.evidence.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteUserSkill(skillId: string) {
    const path = `user_skills/${skillId}`;
    try {
      await deleteDoc(doc(db, 'user_skills', skillId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async listBadges(includeInactiveForAdmin = false): Promise<Badge[]> {
    const path = 'badges';
    try {
      const q = includeInactiveForAdmin
        ? collection(db, path)
        : query(collection(db, path), where('active', '==', true));
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapDocTimestamps<Badge>(d.data()));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveBadge(badge, isNew) {
    const path = `badges/${badge.id}`;
    try {
      if (isNew) {
        await setDoc(doc(db, 'badges', badge.id), {
          ...badge,
          name: badge.name.trim().slice(0, 80),
          description: badge.description.trim().slice(0, 300),
          criteria: badge.criteria.trim().slice(0, 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'badges', badge.id), {
          name: badge.name.trim().slice(0, 80),
          description: badge.description.trim().slice(0, 300),
          criteria: badge.criteria.trim().slice(0, 300),
          category: badge.category.trim().slice(0, 64),
          xpBonus: badge.xpBonus,
          tier: badge.tier,
          iconName: badge.iconName.trim().slice(0, 40),
          active: Boolean(badge.active),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async deleteBadge(badgeId: string) {
    const path = `badges/${badgeId}`;
    try {
      await deleteDoc(doc(db, 'badges', badgeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async listMissions(includeInactiveForAdmin = false): Promise<Mission[]> {
    const path = 'missions';
    try {
      const q = includeInactiveForAdmin
        ? collection(db, path)
        : query(collection(db, path), where('active', '==', true));
      const snap = await getDocs(q);
      return snap.docs.map((d) => mapDocTimestamps<Mission>(d.data()));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveMission(mission, isNew) {
    const path = `missions/${mission.id}`;
    try {
      if (isNew) {
        await setDoc(doc(db, 'missions', mission.id), {
          ...mission,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'missions', mission.id), {
          title: mission.title.trim().slice(0, 100),
          description: mission.description.trim().slice(0, 300),
          area: mission.area.trim().slice(0, 64),
          xpReward: mission.xpReward,
          targetCount: mission.targetCount,
          actionType: mission.actionType,
          active: Boolean(mission.active),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async listUserAchievements(uid: string): Promise<UserAchievement[]> {
    const path = 'user_achievements';
    try {
      const q = query(collection(db, path), where('userId', '==', uid));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapDocTimestamps<UserAchievement>(d.data()))
        .sort((a, b) => b.unlockedAt.localeCompare(a.unlockedAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async listUserXpHistory(uid: string): Promise<XpHistoryEntry[]> {
    const path = 'xp_history';
    try {
      const q = query(collection(db, path), where('userId', '==', uid));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapDocTimestamps<XpHistoryEntry>(d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async listUserActivities(uid: string): Promise<ActivityEvent[]> {
    const path = 'activities';
    try {
      const q = query(collection(db, path), where('userId', '==', uid));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => mapDocTimestamps<ActivityEvent>(d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async createActivityEvent(event) {
    const path = `activities/${event.id}`;
    try {
      await setDoc(doc(db, 'activities', event.id), {
        ...event,
        title: event.title.trim().slice(0, 140),
        description: event.description.trim().slice(0, 500),
        area: event.area.trim().slice(0, 64),
        projectId: (event.projectId || '').slice(0, 64),
        submissionId: (event.submissionId || '').slice(0, 64),
        technologies: event.technologies.slice(0, 15),
        skills: event.skills.slice(0, 15),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async adminApplyApprovalRewards({
    memberUid,
    newTotalXp,
    newLevel,
    mergedTechnologies,
    mergedSkills,
    allBadges,
    completedProjectsIncrement,
  }) {
    const path = `publicProfiles/${memberUid}`;
    const existingProfile = await this.getPublicProfile(memberUid);
    if (!existingProfile) {
      throw new Error('Perfil Tech ID do membro não encontrado para atualização de recompensas.');
    }
    try {
      await updateDoc(doc(db, 'publicProfiles', memberUid), {
        xp: Math.min(1_000_000, newTotalXp),
        level: Math.min(100, Math.max(1, newLevel)),
        completedProjectsCount: existingProfile.completedProjectsCount + completedProjectsIncrement,
        detectedTechnologies: mergedTechnologies.slice(0, 40),
        demonstratedSkills: mergedSkills.slice(0, 40),
        badges: allBadges.slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async recordAuditLog(entry) {
    const path = `auditLogs/${entry.id}`;
    try {
      await setDoc(doc(db, 'auditLogs', entry.id), {
        ...entry,
        summary: entry.summary.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async listAuditLogsForAdmin(): Promise<AuditLog[]> {
    const path = 'auditLogs';
    try {
      const snap = await getDocs(collection(db, path));
      return snap.docs
        .map((d) => mapDocTimestamps<AuditLog>(d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async seedDemoCatalogAndCommunity(adminUid: string) {
    const counts: Record<string, number> = {
      categories: 0,
      technologies: 0,
      projects: 0,
      badges: 0,
      missions: 0,
      profiles: 0,
    };

    for (const cat of DEMO_CATEGORIES) {
      const ref = doc(db, 'categories', cat.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await this.saveCategory(cat, true);
        counts.categories++;
      }
    }

    for (const tech of DEMO_TECHNOLOGIES) {
      const ref = doc(db, 'technologies', tech.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await this.saveTechnology(tech, true);
        counts.technologies++;
      }
    }

    for (const proj of DEMO_PROJECTS) {
      const ref = doc(db, 'projects', proj.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await this.saveProject({ ...proj, createdBy: adminUid }, true);
        counts.projects++;
      }
    }

    for (const badge of DEMO_BADGES) {
      const ref = doc(db, 'badges', badge.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await this.saveBadge(badge, true);
        counts.badges++;
      }
    }

    for (const mission of DEMO_MISSIONS) {
      const ref = doc(db, 'missions', mission.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await this.saveMission(mission, true);
        counts.missions++;
      }
    }

    for (const member of DEMO_COMMUNITY_PROFILES) {
      const ref = doc(db, 'publicProfiles', member.uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...member,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        counts.profiles++;
      }
    }

    const totalSeeded = Object.values(counts).reduce((a, b) => a + b, 0);
    if (totalSeeded > 0) {
      await this.recordAuditLog({
        id: generateSafeId('audit'),
        actorUid: adminUid,
        action: 'seed_demo_data',
        targetType: 'catalog',
        targetId: 'focus-initial-seed',
        summary: `Catálogo populado (${counts.categories} categorias, ${counts.technologies} tecnologias, ${counts.projects} projetos, ${counts.badges} badges, ${counts.missions} missões).`,
      });
    }

    return { seeded: totalSeeded > 0, counts };
  },
};
