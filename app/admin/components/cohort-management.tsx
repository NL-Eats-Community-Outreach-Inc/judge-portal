'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Clock,
  GraduationCap,
  Users,
  Plus,
  RefreshCw,
  Pencil,
  Archive,
  ArrowRightLeft,
  CheckCircle2,
  UserMinus,
  Loader2,
  X,
  UserPlus,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';

import { apiFetch, messageOf } from '@/lib/api/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type CohortStatus = 'draft' | 'active' | 'completed' | 'archived';
type MembershipStatus = 'active' | 'completed' | 'withdrawn' | 'transferred';

interface Cohort {
  id: string;
  name: string;
  description: string | null;
  dayOfWeek: number;
  startTime: string;
  timezone: string;
  startDate: string;
  endDate: string;
  status: CohortStatus;
  createdAt?: string;
}

interface Membership {
  id: string;
  cohortId: string;
  userId: string;
  status: MembershipStatus;
  assignmentSource: string;
  joinedAt: string;
  endedAt: string | null;
  displayName: string | null;
  avatarPath: string | null;
}

interface CohortTeacher {
  teacherId: string;
  displayName: string | null;
  avatarPath: string | null;
  createdAt: string;
}

interface LearnerOption {
  userId: string;
  displayName: string | null;
  email: string;
  activeCohortId: string | null;
  activeCohortName: string | null;
}

interface TeacherOption {
  userId: string;
  displayName: string | null;
  email: string;
}

interface CohortForm {
  name: string;
  description: string;
  dayOfWeek: string;
  startTime: string;
  timezone: string;
  startDate: string;
  endDate: string;
  status: 'draft' | 'active';
}

const EMPTY_FORM: CohortForm = {
  name: '',
  description: '',
  dayOfWeek: '3',
  startTime: '15:00',
  timezone: 'America/St_Johns',
  startDate: '',
  endDate: '',
  status: 'draft',
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatDate(date: string) {
  if (!date) return 'Not set';

  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function statusVariant(status: CohortStatus) {
  switch (status) {
    case 'active':
      return 'default';
    case 'draft':
      return 'secondary';
    case 'completed':
      return 'outline';
    case 'archived':
      return 'destructive';
  }
}

function getError(error: unknown, fallback: string) {
  return messageOf(error, fallback);
}

export default function CohortManagement() {
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedCohort, setSelectedCohort] = useState<Cohort | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [teachers, setTeachers] = useState<CohortTeacher[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCohort, setEditingCohort] = useState<Cohort | null>(null);
  const [form, setForm] = useState<CohortForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [learners, setLearners] = useState<LearnerOption[]>([]);
  const [teachersAvailable, setTeachersAvailable] = useState<TeacherOption[]>([]);
  const peopleLoadedRef = useRef(false);
  const detailRequestRef = useRef(0);
  const [selectedLearnerIds, setSelectedLearnerIds] = useState<string[]>([]);
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
  const [learnerSearch, setLearnerSearch] = useState('');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [targetCohortId, setTargetCohortId] = useState('');

  const [actionLoading, setActionLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [membershipFilter, setMembershipFilter] = useState('all');

  const fetchCohorts = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);

    try {
      const data = await apiFetch<{ cohorts: Cohort[] }>('/api/cohort');
      setCohorts(data.cohorts);
    } catch (error) {
      toast.error('Unable to load cohorts', {
        description: getError(error, 'Please try again.'),
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const fetchPeople = useCallback(async (force = false) => {
    if (peopleLoadedRef.current && !force) return;

    const data = await apiFetch<{ learners: LearnerOption[]; teachers: TeacherOption[] }>(
      '/api/cohort/people'
    );
    setLearners(data.learners);
    setTeachersAvailable(data.teachers);
    peopleLoadedRef.current = true;
  }, []);

  const fetchCohortDetails = useCallback(
    async (cohort: Cohort) => {
      const requestId = ++detailRequestRef.current;
      setDetailsLoading(true);
      setSelectedCohort(cohort);
      setSelectedLearnerIds([]);
      setSelectedTeacherIds([]);

      try {
        const [membershipData, teacherData] = await Promise.all([
          apiFetch<{ memberships: Membership[] }>(`/api/cohort/${cohort.id}/membership`),
          apiFetch<{ teachers: CohortTeacher[] }>(`/api/cohort/${cohort.id}/teachers`),
          fetchPeople(),
        ]);

        if (requestId !== detailRequestRef.current) return;
        setMemberships(membershipData.memberships);
        setTeachers(teacherData.teachers);
      } catch (error) {
        if (requestId === detailRequestRef.current) {
          toast.error('Unable to load cohort details', {
            description: getError(error, 'Please try again.'),
          });
        }
      } finally {
        if (requestId === detailRequestRef.current) setDetailsLoading(false);
      }
    },
    [fetchPeople]
  );

  useEffect(() => {
    fetchCohorts();
  }, [fetchCohorts]);

  const activeCount = cohorts.filter((c) => c.status === 'active').length;
  const draftCount = cohorts.filter((c) => c.status === 'draft').length;
  const completedCount = cohorts.filter((c) => c.status === 'completed').length;

  const filteredMemberships = useMemo(() => {
    return memberships.filter((membership) => {
      const matchesSearch =
        membership.userId.toLowerCase().includes(search.toLowerCase()) ||
        (membership.displayName ?? '').toLowerCase().includes(search.toLowerCase());

      const matchesStatus = membershipFilter === 'all' || membership.status === membershipFilter;

      return matchesSearch && matchesStatus;
    });
  }, [memberships, search, membershipFilter]);

  function openCreateDialog() {
    setEditingCohort(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  }

  function openEditDialog(cohort: Cohort) {
    setEditingCohort(cohort);
    setForm({
      name: cohort.name,
      description: cohort.description ?? '',
      dayOfWeek: String(cohort.dayOfWeek),
      startTime: cohort.startTime.slice(0, 5),
      timezone: cohort.timezone,
      startDate: cohort.startDate,
      endDate: cohort.endDate,
      status: cohort.status === 'active' ? 'active' : 'draft',
    });
    setFormOpen(true);
  }

  async function saveCohort() {
    if (!form.name.trim() || !form.startDate || !form.endDate) {
      toast.error('Please complete the required fields.');
      return;
    }

    if (form.endDate < form.startDate) {
      toast.error('The end date cannot be before the start date.');
      return;
    }

    setSaving(true);

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      dayOfWeek: Number(form.dayOfWeek),
      startTime: form.startTime,
      timezone: form.timezone,
      startDate: form.startDate,
      endDate: form.endDate,
      status: form.status,
    };

    try {
      if (editingCohort) {
        await apiFetch(`/api/cohort/${editingCohort.id}`, {
          method: 'PATCH',
          body: payload,
        });
        toast.success('Cohort updated.');
      } else {
        await apiFetch('/api/cohort', {
          method: 'POST',
          body: payload,
        });
        toast.success('Cohort created.');
      }

      setFormOpen(false);
      await fetchCohorts(true);

      if (editingCohort) {
        const updated = await apiFetch<{ cohort: Cohort }>(`/api/cohort/${editingCohort.id}`);
        setSelectedCohort(updated.cohort);
        await fetchCohortDetails(updated.cohort);
      }
    } catch (error) {
      toast.error('Unable to save cohort', {
        description: getError(error, 'Please check the details and try again.'),
      });
    } finally {
      setSaving(false);
    }
  }

  async function archiveCohort(cohort: Cohort) {
    if (!window.confirm(`Archive ${cohort.name}? Historical records will be preserved.`)) {
      return;
    }

    try {
      await apiFetch(`/api/cohort/${cohort.id}`, { method: 'DELETE' });
      toast.success(`${cohort.name} archived.`);

      if (selectedCohort?.id === cohort.id) {
        setSelectedCohort(null);
        setMemberships([]);
        setTeachers([]);
      }

      await fetchCohorts(true);
    } catch (error) {
      toast.error('Unable to archive cohort', {
        description: getError(error, 'Please try again.'),
      });
    }
  }

  async function assignStudents() {
    if (!selectedCohort || selectedLearnerIds.length === 0) return;

    setActionLoading(true);

    try {
      const result = await apiFetch<{ assignedCount: number }>(
        `/api/cohort/${selectedCohort.id}/membership`,
        {
          method: 'POST',
          body: { userIds: selectedLearnerIds },
        }
      );

      toast.success(
        `${result.assignedCount} ${result.assignedCount === 1 ? 'learner' : 'learners'} assigned to ${selectedCohort.name}.`
      );
      setSelectedLearnerIds([]);
      setLearnerSearch('');
      await Promise.all([fetchCohortDetails(selectedCohort), fetchPeople(true)]);
    } catch (error) {
      toast.error('Unable to assign learners', {
        description: getError(
          error,
          'Some selected learners may already belong to another cohort.'
        ),
      });
      await fetchCohortDetails(selectedCohort);
    } finally {
      setActionLoading(false);
    }
  }

  async function updateMembership(
    membership: Membership,
    action: 'move' | 'complete' | 'withdraw'
  ) {
    if (!selectedCohort) return;

    if (action === 'move' && !targetCohortId) {
      toast.error('Select a destination cohort first.');
      return;
    }

    const messages = {
      move: 'Move this student to the selected cohort?',
      complete: 'Mark this student as having completed the cohort?',
      withdraw: 'Withdraw this student from the cohort?',
    };

    if (!window.confirm(messages[action])) return;

    setActionLoading(true);

    try {
      await apiFetch(`/api/cohort/${selectedCohort.id}/membership`, {
        method: 'PATCH',
        body: {
          userId: membership.userId,
          action,
          ...(action === 'move' ? { toCohortId: targetCohortId } : {}),
        },
      });

      toast.success(
        action === 'move'
          ? 'Student moved successfully.'
          : action === 'complete'
            ? 'Student marked as completed.'
            : 'Student withdrawn.'
      );

      setTargetCohortId('');
      await Promise.all([
        fetchCohortDetails(selectedCohort),
        fetchPeople(true),
        fetchCohorts(true),
      ]);
    } catch (error) {
      toast.error('Unable to update membership', {
        description: getError(error, 'Please try again.'),
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function assignTeachers() {
    if (!selectedCohort || selectedTeacherIds.length === 0) return;

    setActionLoading(true);

    try {
      const result = await apiFetch<{ assignedCount: number }>(
        `/api/cohort/${selectedCohort.id}/teachers`,
        {
          method: 'POST',
          body: { teacherIds: selectedTeacherIds },
        }
      );

      toast.success(
        `${result.assignedCount} ${result.assignedCount === 1 ? 'teacher' : 'teachers'} assigned.`
      );
      setSelectedTeacherIds([]);
      setTeacherSearch('');
      await fetchCohortDetails(selectedCohort);
    } catch (error) {
      toast.error('Unable to assign teachers', {
        description: getError(error, 'Please check the selected teachers and try again.'),
      });
      await fetchCohortDetails(selectedCohort);
    } finally {
      setActionLoading(false);
    }
  }

  async function removeTeacher(id: string) {
    if (!selectedCohort) return;
    if (!window.confirm('Remove this teacher from the cohort?')) return;

    setActionLoading(true);

    try {
      await apiFetch(
        `/api/cohort/${selectedCohort.id}/teachers?teacherId=${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );

      toast.success('Teacher removed.');
      await fetchCohortDetails(selectedCohort);
    } catch (error) {
      toast.error('Unable to remove teacher', {
        description: getError(error, 'Please try again.'),
      });
    } finally {
      setActionLoading(false);
    }
  }

  const availableTargets = cohorts.filter(
    (cohort) =>
      cohort.id !== selectedCohort?.id &&
      cohort.status !== 'completed' &&
      cohort.status !== 'archived'
  );

  if (loading) {
    return (
      <div className="flex min-h-48 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <GraduationCap className="h-6 w-6 text-primary" />
            <h2 className="text-2xl font-bold tracking-tight">Cohort Management</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Create cohorts, manage enrollment, and assign teachers.
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={() => fetchCohorts(true)} disabled={refreshing}>
            <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button onClick={openCreateDialog}>
            <Plus className="mr-2 h-4 w-4" />
            Create Cohort
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-lg bg-primary/10 p-3">
              <GraduationCap className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold">{cohorts.length}</p>
              <p className="text-sm text-muted-foreground">Total cohorts</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-lg bg-green-500/10 p-3">
              <CheckCircle2 className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <p className="text-2xl font-bold">{activeCount}</p>
              <p className="text-sm text-muted-foreground">Active cohorts</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-lg bg-yellow-500/10 p-3">
              <CalendarDays className="h-6 w-6 text-yellow-600" />
            </div>
            <div>
              <p className="text-2xl font-bold">{draftCount}</p>
              <p className="text-sm text-muted-foreground">Draft cohorts</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-lg bg-muted p-3">
              <BookOpen className="h-6 w-6 text-muted-foreground" />
            </div>
            <div>
              <p className="text-2xl font-bold">{completedCount}</p>
              <p className="text-sm text-muted-foreground">Completed cohorts</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Cohort list */}
      <div className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold">All Cohorts</h3>
          <p className="text-sm text-muted-foreground">
            Select a cohort to manage its students and teachers.
          </p>
        </div>

        {cohorts.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
              <GraduationCap className="mb-3 h-10 w-10 text-muted-foreground" />
              <h3 className="font-semibold">No cohorts created yet</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Create your first cohort to start organizing students and teachers.
              </p>
              <Button className="mt-4" onClick={openCreateDialog}>
                <Plus className="mr-2 h-4 w-4" />
                Create your first cohort
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {cohorts.map((cohort) => (
              <Card
                key={cohort.id}
                className={`transition-colors ${
                  selectedCohort?.id === cohort.id ? 'border-primary' : ''
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="text-lg">{cohort.name}</CardTitle>
                      <CardDescription className="mt-1">
                        {cohort.description || 'No description provided'}
                      </CardDescription>
                    </div>
                    <Badge variant={statusVariant(cohort.status)}>{cohort.status}</Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid gap-3 text-sm sm:grid-cols-2">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <CalendarDays className="h-4 w-4 shrink-0" />
                      <span>{DAYS[cohort.dayOfWeek]}</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Clock className="h-4 w-4 shrink-0" />
                      <span>
                        {cohort.startTime.slice(0, 5)} · {cohort.timezone}
                      </span>
                    </div>
                    <div className="text-muted-foreground sm:col-span-2">
                      {formatDate(cohort.startDate)} – {formatDate(cohort.endDate)}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    <Button size="sm" onClick={() => fetchCohortDetails(cohort)}>
                      <Users className="mr-2 h-4 w-4" />
                      Manage
                    </Button>

                    <Button size="sm" variant="outline" onClick={() => openEditDialog(cohort)}>
                      <Pencil className="mr-2 h-4 w-4" />
                      Edit
                    </Button>

                    {cohort.status !== 'archived' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-destructive hover:text-destructive"
                        onClick={() => archiveCohort(cohort)}
                      >
                        <Archive className="mr-2 h-4 w-4" />
                        Archive
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Selected cohort management */}
      {selectedCohort && (
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  {selectedCohort.name}
                </CardTitle>
                <CardDescription>Manage enrollment and teacher assignments.</CardDescription>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Close cohort details"
                onClick={() => {
                  setSelectedCohort(null);
                  setMemberships([]);
                  setTeachers([]);
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            {detailsLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <Tabs defaultValue="students" className="space-y-4">
                <TabsList>
                  <TabsTrigger value="students">
                    <Users className="mr-2 h-4 w-4" />
                    Students ({memberships.filter((m) => m.status === 'active').length})
                  </TabsTrigger>
                  <TabsTrigger value="teachers">
                    <GraduationCap className="mr-2 h-4 w-4" />
                    Teachers ({teachers.length})
                  </TabsTrigger>
                </TabsList>

                {/* Students */}
                <TabsContent value="students" className="space-y-5">
                  <div className="space-y-3 rounded-lg border p-4">
                    <div>
                      <h4 className="mb-1 font-medium">Assign learners</h4>
                      <p className="text-sm text-muted-foreground">
                        Search and select one or more learners. Learners already enrolled in another
                        cohort cannot be selected.
                      </p>
                    </div>
                    <Input
                      value={learnerSearch}
                      onChange={(e) => setLearnerSearch(e.target.value)}
                      placeholder="Search learners by name or email..."
                    />
                    <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
                      {learners
                        .filter((learner) => {
                          const query = learnerSearch.toLowerCase();
                          return `${learner.displayName} ${learner.email}`
                            .toLowerCase()
                            .includes(query);
                        })
                        .map((learner) => {
                          const alreadyInThisCohort = learner.activeCohortId === selectedCohort.id;
                          const assignedElsewhere = Boolean(
                            learner.activeCohortId && !alreadyInThisCohort
                          );
                          const disabled = alreadyInThisCohort || assignedElsewhere;
                          return (
                            <label
                              key={learner.userId}
                              className={`flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
                            >
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-primary"
                                checked={selectedLearnerIds.includes(learner.userId)}
                                disabled={disabled || actionLoading}
                                onChange={(event) =>
                                  setSelectedLearnerIds((current) =>
                                    event.target.checked
                                      ? [...current, learner.userId]
                                      : current.filter((id) => id !== learner.userId)
                                  )
                                }
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block font-medium">
                                  {learner.displayName || 'Unnamed learner'}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {learner.email}
                                </span>
                              </span>
                              {alreadyInThisCohort ? (
                                <Badge variant="secondary">Already enrolled</Badge>
                              ) : assignedElsewhere ? (
                                <Badge variant="outline">
                                  In {learner.activeCohortName || 'another cohort'}
                                </Badge>
                              ) : null}
                            </label>
                          );
                        })}
                      {learners.filter((learner) =>
                        `${learner.displayName} ${learner.email}`
                          .toLowerCase()
                          .includes(learnerSearch.toLowerCase())
                      ).length === 0 && (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                          No learners match your search.
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">
                        {selectedLearnerIds.length} selected
                      </p>
                      <Button
                        onClick={assignStudents}
                        disabled={actionLoading || selectedLearnerIds.length === 0}
                      >
                        {actionLoading ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <UserPlus className="mr-2 h-4 w-4" />
                        )}
                        Assign selected learners
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search by name or user ID..."
                      className="sm:max-w-sm"
                    />
                    <Select value={membershipFilter} onValueChange={setMembershipFilter}>
                      <SelectTrigger className="sm:w-48">
                        <SelectValue placeholder="Membership status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All memberships</SelectItem>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="withdrawn">Withdrawn</SelectItem>
                        <SelectItem value="transferred">Transferred</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {filteredMemberships.length === 0 ? (
                    <div className="rounded-lg border border-dashed py-10 text-center">
                      <Users className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                      <p className="font-medium">No matching students</p>
                      <p className="text-sm text-muted-foreground">
                        Try another search or assign a learner.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredMemberships.map((membership) => (
                        <div
                          key={membership.id}
                          className="flex flex-col gap-3 rounded-lg border p-4 lg:flex-row lg:items-center lg:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {membership.displayName || 'Unnamed learner'}
                            </p>
                            <p className="break-all text-xs text-muted-foreground">
                              {membership.userId}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <Badge
                                variant={membership.status === 'active' ? 'default' : 'secondary'}
                              >
                                {membership.status}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                Joined {formatDate(membership.joinedAt.slice(0, 10))}
                              </span>
                            </div>
                          </div>

                          {membership.status === 'active' && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Select value={targetCohortId} onValueChange={setTargetCohortId}>
                                <SelectTrigger className="w-full sm:w-44">
                                  <SelectValue placeholder="Move to..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {availableTargets.map((target) => (
                                    <SelectItem key={target.id} value={target.id}>
                                      {target.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>

                              <Button
                                size="sm"
                                variant="outline"
                                disabled={actionLoading || !targetCohortId}
                                onClick={() => updateMembership(membership, 'move')}
                              >
                                <ArrowRightLeft className="mr-2 h-4 w-4" />
                                Move
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                disabled={actionLoading}
                                onClick={() => updateMembership(membership, 'complete')}
                              >
                                <CheckCircle2 className="mr-2 h-4 w-4" />
                                Complete
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                className="text-destructive hover:text-destructive"
                                disabled={actionLoading}
                                onClick={() => updateMembership(membership, 'withdraw')}
                              >
                                <UserMinus className="mr-2 h-4 w-4" />
                                Withdraw
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                {/* Teachers */}
                <TabsContent value="teachers" className="space-y-5">
                  <div className="space-y-3 rounded-lg border p-4">
                    <div>
                      <h4 className="mb-1 font-medium">Assign teachers</h4>
                      <p className="text-sm text-muted-foreground">
                        Search and select one or more teachers. Teachers may belong to multiple
                        cohorts.
                      </p>
                    </div>
                    <Input
                      value={teacherSearch}
                      onChange={(e) => setTeacherSearch(e.target.value)}
                      placeholder="Search teachers by name or email..."
                    />
                    <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
                      {teachersAvailable
                        .filter((teacher) =>
                          `${teacher.displayName} ${teacher.email}`
                            .toLowerCase()
                            .includes(teacherSearch.toLowerCase())
                        )
                        .map((teacher) => {
                          const alreadyAssigned = teachers.some(
                            (assigned) => assigned.teacherId === teacher.userId
                          );
                          return (
                            <label
                              key={teacher.userId}
                              className={`flex items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted ${alreadyAssigned ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                            >
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-primary"
                                checked={selectedTeacherIds.includes(teacher.userId)}
                                disabled={alreadyAssigned || actionLoading}
                                onChange={(event) =>
                                  setSelectedTeacherIds((current) =>
                                    event.target.checked
                                      ? [...current, teacher.userId]
                                      : current.filter((id) => id !== teacher.userId)
                                  )
                                }
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block font-medium">
                                  {teacher.displayName || 'Unnamed teacher'}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {teacher.email}
                                </span>
                              </span>
                              {alreadyAssigned && (
                                <Badge variant="secondary">Already assigned</Badge>
                              )}
                            </label>
                          );
                        })}
                      {teachersAvailable.filter((teacher) =>
                        `${teacher.displayName} ${teacher.email}`
                          .toLowerCase()
                          .includes(teacherSearch.toLowerCase())
                      ).length === 0 && (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                          No teachers match your search.
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">
                        {selectedTeacherIds.length} selected
                      </p>
                      <Button
                        onClick={assignTeachers}
                        disabled={actionLoading || selectedTeacherIds.length === 0}
                      >
                        {actionLoading ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <UserPlus className="mr-2 h-4 w-4" />
                        )}
                        Assign selected teachers
                      </Button>
                    </div>
                  </div>

                  {teachers.length === 0 ? (
                    <div className="rounded-lg border border-dashed py-10 text-center">
                      <GraduationCap className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                      <p className="font-medium">No teachers assigned</p>
                      <p className="text-sm text-muted-foreground">
                        Assign a teacher using their user ID.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {teachers.map((teacher) => (
                        <div
                          key={teacher.teacherId}
                          className="flex items-center justify-between gap-3 rounded-lg border p-4"
                        >
                          <div className="min-w-0">
                            <p className="font-medium">
                              {teacher.displayName || 'Unnamed teacher'}
                            </p>
                            <p className="break-all text-xs text-muted-foreground">
                              {teacher.teacherId}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:text-destructive"
                            disabled={actionLoading}
                            onClick={() => removeTeacher(teacher.teacherId)}
                          >
                            <UserMinus className="mr-2 h-4 w-4" />
                            Remove
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create / Edit dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingCohort ? 'Edit Cohort' : 'Create Cohort'}</DialogTitle>
            <DialogDescription>Configure the cohort schedule and program dates.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="cohort-name">Cohort name</Label>
              <Input
                id="cohort-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Cohort 1"
              />
              <p className="text-xs text-muted-foreground">
                Use the naming convention Cohort 1, Cohort 2, etc.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cohort-description">Description</Label>
              <Input
                id="cohort-description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Optional cohort description"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Meeting day</Label>
                <Select
                  value={form.dayOfWeek}
                  onValueChange={(value) => setForm({ ...form, dayOfWeek: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS.map((day, index) => (
                      <SelectItem key={day} value={String(index)}>
                        {day}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="cohort-time">Start time</Label>
                <Input
                  id="cohort-time"
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cohort-timezone">Timezone</Label>
              <Input
                id="cohort-timezone"
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                placeholder="America/St_Johns"
              />
              <p className="text-xs text-muted-foreground">
                Use an IANA timezone, such as America/St_Johns or America/Toronto.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="cohort-start">Start date</Label>
                <Input
                  id="cohort-start"
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="cohort-end">End date</Label>
                <Input
                  id="cohort-end"
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={form.status}
                onValueChange={(value: 'draft' | 'active') => setForm({ ...form, status: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveCohort} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingCohort ? 'Save Changes' : 'Create Cohort'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
