import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MoreHorizontal, Eye, Ban, Plus, KeyRound, LogIn, Unlock, Trash2, Pencil, Building2, Briefcase, Calendar, Phone, Mail, Shield, User as UserIcon, Hash, Copy } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { LaravelApiError } from '@/integrations/laravel/client';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { getUsers, suspendUser, unsuspendUser, resetUserPassword, deleteAdminUser, updateAdminUser, getUserDetails, type AdminUser } from '@/services/adminUsersGateway';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Download } from 'lucide-react';
import { exportRowsToCsv } from '@/utils/csv';
import { format as formatDate } from 'date-fns';

interface UserEmployee {
  id: string;
  employee_code: string;
  full_name_ar: string | null;
  full_name_en: string | null;
  department: string | null;
  employment_type: string | null;
  hire_date: string | null;
  status: string | null;
  phone: string | null;
  position?: { id: string; name: string } | null;
}

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'manager' | 'admin' | 'accountant';
  avatar_url: string | null;
  phone: string | null;
  created_at: string;
  suspended_at: string | null;
  employee?: UserEmployee | null;
}

/** Role badge styling — all derived from the active theme accent so
 *  they adapt when the admin switches accent color from the theme menu. */
const ROLE_BADGE_VARIANT: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  admin: 'default',       // solid primary
  manager: 'outline',     // outlined, tinted primary
  accountant: 'outline',  // outlined, tinted accent
  user: 'secondary',      // muted neutral
};

const ROLE_BADGE_CLASS: Record<string, string> = {
  admin: '',                                                  // default variant already uses primary
  manager: 'border-primary/40 bg-primary/10 text-primary',
  accountant: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  user: '',                                                   // secondary variant already uses muted
};

export default function AdminUsers() {
  const navigate = useNavigate();
  const { user: currentUser, impersonate } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [suspendDialogOpen, setSuspendDialogOpen] = useState(false);
  const [unsuspendDialogOpen, setUnsuspendDialogOpen] = useState(false);
  const [resetPasswordDialogOpen, setResetPasswordDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [viewDetailsDialogOpen, setViewDetailsDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [detailsUser, setDetailsUser] = useState<UserProfile | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Edit form fields
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<'user' | 'manager' | 'admin' | 'accountant'>('user');
  const [editSaving, setEditSaving] = useState(false);

  // Filter state — both are passed through to the backend's existing
  // `role` / `status` query params on the /admin/users endpoint.
  const [roleFilter, setRoleFilter] = useState<'all' | 'user' | 'manager' | 'admin'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const params: any = {
        page: currentPage,
        per_page: perPage,
      };

      if (search) {
        params.search = search;
      }
      if (roleFilter !== 'all') {
        params.role = roleFilter;
      }
      if (statusFilter !== 'all') {
        params.status = statusFilter;
      }

      const result = await getUsers(params);

      // Map Laravel users to UserProfile format
      const mappedUsers: UserProfile[] = result.data.map((user: AdminUser) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar_url: user.avatar_url || null,
        phone: user.phone || null,
        created_at: user.created_at,
        suspended_at: user.suspended_at || null,
      }));

      setUsers(mappedUsers);
      setTotalPages(result.meta.last_page || 1);
      setTotal(result.meta.total || 0);
    } catch (error: any) {
      console.error('Error fetching users:', error);
      toast.error(error.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [currentPage, perPage, roleFilter, statusFilter]);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (currentPage === 1) {
        fetchUsers();
      } else {
        setCurrentPage(1);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [search]);

  // CSV export — dumps the currently-loaded page. To export more,
  // bump page size to 100 and click again.
  const handleExport = () => {
    if (users.length === 0) {
      toast.info('Nothing to export on this page.');
      return;
    }
    exportRowsToCsv('users', users, [
      { header: 'Name', value: u => u.name },
      { header: 'Email', value: u => u.email },
      { header: 'Phone', value: u => u.phone ?? '' },
      { header: 'Role', value: u => u.role },
      { header: 'Joined', value: u => formatDate(new Date(u.created_at), 'yyyy-MM-dd') },
      { header: 'Status', value: u => (u.suspended_at ? 'Suspended' : 'Active') },
    ]);
    toast.success(`Exported ${users.length} ${users.length === 1 ? 'user' : 'users'}.`);
  };

  const handleSuspend = async () => {
    if (!selectedUser) return;

    try {
      setActionLoading(true);
      await suspendUser(selectedUser.id);
      toast.success(`User ${selectedUser.name} has been suspended`);

      // Refresh users list
      const result = await getUsers();
      const mappedUsers: UserProfile[] = result.data.map((user: AdminUser) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar_url: user.avatar_url || null,
        phone: user.phone || null,
        created_at: user.created_at,
        suspended_at: user.suspended_at || null,
      }));
      setUsers(mappedUsers);

      setSuspendDialogOpen(false);
      setSelectedUser(null);
    } catch (error: any) {
      toast.error(error.message || 'Failed to suspend user');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnsuspend = async () => {
    if (!selectedUser) return;

    try {
      setActionLoading(true);
      await unsuspendUser(selectedUser.id);
      toast.success(`User ${selectedUser.name} has been reactivated`);

      // Refresh users list
      const result = await getUsers();
      const mappedUsers: UserProfile[] = result.data.map((user: AdminUser) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar_url: user.avatar_url || null,
        phone: user.phone || null,
        created_at: user.created_at,
        suspended_at: user.suspended_at || null,
      }));
      setUsers(mappedUsers);

      setUnsuspendDialogOpen(false);
      setSelectedUser(null);
    } catch (error: any) {
      toast.error(error.message || 'Failed to unsuspend user');
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!selectedUser) return;

    try {
      setActionLoading(true);
      const result = await resetUserPassword(selectedUser.id);
      setTempPassword(result.temporary_password);
      toast.success('Password reset successfully');
    } catch (error: any) {
      toast.error(error.message || 'Failed to reset password');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopyTempPassword = async () => {
    if (!tempPassword) return;

    try {
      await navigator.clipboard.writeText(tempPassword);
      toast.success('Temporary password copied');
    } catch {
      toast.error('Could not copy temporary password');
    }
  };

  const closeResetPasswordDialog = () => {
    setResetPasswordDialogOpen(false);
    setSelectedUser(null);
    setTempPassword(null);
    setActionLoading(false);

    // Refresh users list
    getUsers().then(result => {
      const mappedUsers: UserProfile[] = result.data.map((user: AdminUser) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar_url: user.avatar_url || null,
        phone: user.phone || null,
        created_at: user.created_at,
        suspended_at: user.suspended_at || null,
      }));
      setUsers(mappedUsers);
    });
  };

  const handleDelete = async () => {
    if (!selectedUser) return;

    try {
      setActionLoading(true);
      await deleteAdminUser(selectedUser.id);
      toast.success(`User ${selectedUser.name} has been deleted`);
      setDeleteDialogOpen(false);
      setSelectedUser(null);
      fetchUsers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete user');
    } finally {
      setActionLoading(false);
    }
  };

  const openEditDialog = (user: UserProfile) => {
    setSelectedUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditPhone(user.phone || '');
    setEditRole(user.role);
    setEditDialogOpen(true);
  };

  const handleEditSave = async () => {
    if (!selectedUser) return;
    try {
      setEditSaving(true);
      await updateAdminUser(selectedUser.id, {
        name: editName,
        email: editEmail,
        phone: editPhone || null,
        role: editRole,
      });
      toast.success(`User ${editName} updated successfully`);
      setEditDialogOpen(false);
      setSelectedUser(null);
      fetchUsers();
    } catch (error) {
      if (error instanceof LaravelApiError && error.details) {
        const details = error.details as Record<string, string[]>;
        const msgs = Object.values(details).flat().join(', ');
        toast.error(msgs || error.message);
      } else {
        toast.error(error instanceof Error ? error.message : 'Failed to update user');
      }
    } finally {
      setEditSaving(false);
    }
  };

  const openViewDetails = async (user: UserProfile) => {
    setDetailsUser(user);
    setViewDetailsDialogOpen(true);
    setDetailsLoading(true);
    try {
      const fullUser = await getUserDetails(user.id);
      setDetailsUser({
        id: fullUser.id,
        name: fullUser.name,
        email: fullUser.email,
        role: fullUser.role,
        avatar_url: fullUser.avatar_url || null,
        phone: fullUser.phone || null,
        created_at: fullUser.created_at,
        suspended_at: fullUser.suspended_at || null,
        employee: fullUser.employee || null,
      });
    } catch {
      // Keep the basic data we already have
    } finally {
      setDetailsLoading(false);
    }
  };

  const getInitials = (name: string | null) => {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const isSuspended = (user: UserProfile) => user.suspended_at !== null;

  return (
    <AdminLayout title="Users">
      <div className="space-y-6">
        {/* Header — search + filters + export + add */}
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>

          <Select
            value={roleFilter}
            onValueChange={value => {
              setRoleFilter(value as 'all' | 'user' | 'manager' | 'admin');
              setCurrentPage(1);
            }}
          >
            <SelectTrigger className="sm:w-[160px]" aria-label="Filter by role">
              <SelectValue placeholder="All roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="manager">Manager</SelectItem>
              <SelectItem value="accountant">Accountant</SelectItem>
              <SelectItem value="user">Engineer</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={value => {
              setStatusFilter(value as 'all' | 'active' | 'suspended');
              setCurrentPage(1);
            }}
          >
            <SelectTrigger className="sm:w-[160px]" aria-label="Filter by status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-2 sm:ml-auto">
            <Button variant="outline" onClick={handleExport} className="gap-2">
              <Download className="h-4 w-4" />
              Export
            </Button>
            <Button onClick={() => navigate('/admin/users/new')} className="gap-2">
              <Plus className="h-4 w-4" />
              Add User
            </Button>
          </div>
        </div>

        {/* Users Table */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead className="hidden md:table-cell">Phone</TableHead>
                  <TableHead className="hidden lg:table-cell">Role</TableHead>
                  <TableHead className="hidden sm:table-cell">Joined</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-10 w-40" /></TableCell>
                      <TableCell className="hidden md:table-cell"><Skeleton className="h-4 w-24" /></TableCell>
                      <TableCell className="hidden lg:table-cell"><Skeleton className="h-4 w-32" /></TableCell>
                      <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-6 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-8 w-8" /></TableCell>
                    </TableRow>
                  ))
                ) : users.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No users found
                    </TableCell>
                  </TableRow>
                ) : (
                  users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9">
                            <AvatarImage src={user.avatar_url || undefined} />
                            <AvatarFallback className="bg-primary/10 text-primary text-xs">
                              {getInitials(user.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium text-foreground">
                              {user.name || 'Unnamed User'}
                            </p>
                            <p className="text-xs text-muted-foreground truncate max-w-[150px]">
                              {user.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-muted-foreground">
                        {user.phone || '-'}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <Badge
                          variant={ROLE_BADGE_VARIANT[user.role] ?? 'outline'}
                          className={ROLE_BADGE_CLASS[user.role] ?? ''}
                        >
                          {user.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell text-muted-foreground">
                        {format(new Date(user.created_at), 'MMM d, yyyy')}
                      </TableCell>
                      <TableCell>
                        {isSuspended(user) ? (
                          <Badge variant="destructive">Suspended</Badge>
                        ) : (
                          <Badge variant="default">Active</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => openViewDetails(user)}
                            >
                              <Eye className="h-4 w-4 mr-2" />
                              View Details
                            </DropdownMenuItem>

                            <DropdownMenuItem
                              onClick={() => openEditDialog(user)}
                            >
                              <Pencil className="h-4 w-4 mr-2" />
                              Edit User
                            </DropdownMenuItem>

                            {/* Login as — impersonate this user. Hidden for self. */}
                            {user.id !== currentUser?.id && (
                              <DropdownMenuItem
                                onClick={async () => {
                                  try {
                                    await impersonate(user.id);
                                  } catch (error) {
                                    toast.error(
                                      error instanceof LaravelApiError
                                        ? error.message
                                        : 'Failed to impersonate user.',
                                    );
                                  }
                                }}
                              >
                                <LogIn className="h-4 w-4 mr-2" />
                                Login as
                              </DropdownMenuItem>
                            )}

                            {/* Suspend/Unsuspend — hidden for the current admin
                                so they can't lock themselves out. */}
                            {user.id !== currentUser?.id && (
                              isSuspended(user) ? (
                                <DropdownMenuItem
                                  onClick={() => {
                                    setSelectedUser(user);
                                    setUnsuspendDialogOpen(true);
                                  }}
                                >
                                  <Unlock className="h-4 w-4 mr-2" />
                                  Unsuspend User
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => {
                                    setSelectedUser(user);
                                    setSuspendDialogOpen(true);
                                  }}
                                >
                                  <Ban className="h-4 w-4 mr-2" />
                                  Suspend User
                                </DropdownMenuItem>
                              )
                            )}

                            <DropdownMenuItem
                              onClick={() => {
                                setSelectedUser(user);
                                setResetPasswordDialogOpen(true);
                              }}
                            >
                              <KeyRound className="h-4 w-4 mr-2" />
                              Reset Password
                            </DropdownMenuItem>

                            {/* Delete — hidden for self (an admin can't
                                delete their own account). */}
                            {user.id !== currentUser?.id && (
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => {
                                  setSelectedUser(user);
                                  setDeleteDialogOpen(true);
                                }}
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete User
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Suspend User Dialog */}
        <AlertDialog open={suspendDialogOpen} onOpenChange={setSuspendDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Suspend User</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to suspend {selectedUser?.name}?
                They will not be able to log in until unsuspended.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleSuspend}
                disabled={actionLoading}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {actionLoading ? 'Suspending...' : 'Suspend User'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Unsuspend User Dialog */}
        <AlertDialog open={unsuspendDialogOpen} onOpenChange={setUnsuspendDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Unsuspend User</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to reactivate {selectedUser?.name}?
                They will be able to log in again.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleUnsuspend}
                disabled={actionLoading}
              >
                {actionLoading ? 'Reactivating...' : 'Reactivate User'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Reset Password Dialog */}
        <Dialog open={resetPasswordDialogOpen} onOpenChange={closeResetPasswordDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reset Password</DialogTitle>
              <DialogDescription>
                {tempPassword ? (
                  <div className="space-y-4 mt-4">
                    <p>Password has been reset for {selectedUser?.name}.</p>
                    <div className="bg-muted p-4 rounded-lg">
                      <p className="text-sm font-medium mb-2">Temporary Password:</p>
                      <p className="text-lg font-mono font-bold break-all">{tempPassword}</p>
                      <p className="text-xs text-muted-foreground mt-2">
                        Share this password with the user via a secure channel.
                        They should change it after logging in.
                      </p>
                    </div>
                  </div>
                ) : (
                  `Are you sure you want to reset the password for ${selectedUser?.name}?
                  A new temporary password will be generated.`
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              {tempPassword ? (
                <>
                  <Button variant="outline" onClick={handleCopyTempPassword}>
                    <Copy className="h-4 w-4 mr-2" />
                    Copy Password
                  </Button>
                  <Button onClick={closeResetPasswordDialog}>Close</Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={closeResetPasswordDialog} disabled={actionLoading}>
                    Cancel
                  </Button>
                  <Button onClick={handleResetPassword} disabled={actionLoading}>
                    {actionLoading ? 'Resetting...' : 'Reset Password'}
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete User Dialog */}
        <AlertDialog
          open={deleteDialogOpen}
          dismissible={!actionLoading}
          onOpenChange={open => {
            if (actionLoading) return;
            setDeleteDialogOpen(open);
            if (!open) setSelectedUser(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete User</AlertDialogTitle>
              <AlertDialogDescription>
                Delete {selectedUser?.name}? Their login is removed and they can no longer sign in.
                Any linked employee record is kept in the directory but unlinked from this login.
                This can't be undone from here.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={actionLoading}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                disabled={actionLoading}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {actionLoading ? 'Deleting...' : 'Delete User'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* View Details Dialog — full user + employee data */}
        <Dialog open={viewDetailsDialogOpen} onOpenChange={setViewDetailsDialogOpen}>
          <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>User Details</DialogTitle>
              <DialogDescription>
                Full account and employee information.
              </DialogDescription>
            </DialogHeader>

            {detailsUser && (
              <div className="space-y-5">
                {/* Header with avatar */}
                <div className="flex items-center gap-4">
                  <Avatar className="h-14 w-14">
                    <AvatarImage src={detailsUser.avatar_url ?? undefined} alt={detailsUser.name} />
                    <AvatarFallback className="bg-primary/10 text-primary text-lg">
                      {getInitials(detailsUser.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-lg truncate">{detailsUser.name}</h3>
                    <p className="text-sm text-muted-foreground truncate">{detailsUser.email}</p>
                    <div className="flex gap-2 mt-1">
                      <Badge
                        variant={ROLE_BADGE_VARIANT[detailsUser.role] ?? 'outline'}
                        className={ROLE_BADGE_CLASS[detailsUser.role] ?? ''}
                      >
                        {detailsUser.role}
                      </Badge>
                      <Badge variant={isSuspended(detailsUser) ? 'destructive' : 'default'}>
                        {isSuspended(detailsUser) ? 'Suspended' : 'Active'}
                      </Badge>
                    </div>
                  </div>
                </div>

                <Separator />

                <Tabs defaultValue="account" className="w-full">
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="account">Account</TabsTrigger>
                    <TabsTrigger value="employee" disabled={!detailsUser.employee}>
                      Employee
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="account" className="mt-4 space-y-3">
                    {detailsLoading ? (
                      <div className="space-y-2">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Skeleton key={i} className="h-5 w-full" />
                        ))}
                      </div>
                    ) : (
                      <dl className="space-y-3 text-sm">
                        <div className="flex items-center gap-3">
                          <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-24 shrink-0">Email</dt>
                          <dd className="truncate">{detailsUser.email}</dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-24 shrink-0">Phone</dt>
                          <dd>{detailsUser.phone || '—'}</dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Shield className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-24 shrink-0">Role</dt>
                          <dd className="capitalize">{detailsUser.role}</dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-24 shrink-0">Joined</dt>
                          <dd>{format(new Date(detailsUser.created_at), 'MMM d, yyyy')}</dd>
                        </div>
                        {isSuspended(detailsUser) && detailsUser.suspended_at && (
                          <div className="flex items-center gap-3">
                            <Ban className="h-4 w-4 text-destructive shrink-0" />
                            <dt className="text-muted-foreground w-24 shrink-0">Suspended</dt>
                            <dd className="text-destructive">
                              {format(new Date(detailsUser.suspended_at), 'MMM d, yyyy')}
                            </dd>
                          </div>
                        )}
                        <div className="flex items-center gap-3">
                          <Hash className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-24 shrink-0">User ID</dt>
                          <dd className="font-mono text-xs break-all">{detailsUser.id}</dd>
                        </div>
                      </dl>
                    )}
                  </TabsContent>

                  <TabsContent value="employee" className="mt-4 space-y-3">
                    {detailsLoading ? (
                      <div className="space-y-2">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Skeleton key={i} className="h-5 w-full" />
                        ))}
                      </div>
                    ) : detailsUser.employee ? (
                      <dl className="space-y-3 text-sm">
                        <div className="flex items-center gap-3">
                          <Hash className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Employee Code</dt>
                          <dd className="font-mono">{detailsUser.employee.employee_code}</dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <UserIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Name (EN)</dt>
                          <dd>{detailsUser.employee.full_name_en || '—'}</dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <UserIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Name (AR)</dt>
                          <dd dir="rtl">{detailsUser.employee.full_name_ar || '—'}</dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Department</dt>
                          <dd className="capitalize">{detailsUser.employee.department || '—'}</dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Briefcase className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Position</dt>
                          <dd>{detailsUser.employee.position?.name || '—'}</dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Briefcase className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Type</dt>
                          <dd className="capitalize">
                            {detailsUser.employee.employment_type?.replace('_', ' ') || '—'}
                          </dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Hire Date</dt>
                          <dd>
                            {detailsUser.employee.hire_date
                              ? format(new Date(detailsUser.employee.hire_date), 'MMM d, yyyy')
                              : '—'}
                          </dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Phone</dt>
                          <dd>{detailsUser.employee.phone || '—'}</dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Shield className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Status</dt>
                          <dd>
                            <Badge variant={detailsUser.employee.status === 'active' ? 'default' : 'secondary'}>
                              {detailsUser.employee.status || '—'}
                            </Badge>
                          </dd>
                        </div>
                        <div className="flex items-center gap-3">
                          <Hash className="h-4 w-4 text-muted-foreground shrink-0" />
                          <dt className="text-muted-foreground w-28 shrink-0">Employee ID</dt>
                          <dd className="font-mono text-xs break-all">{detailsUser.employee.id}</dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="text-muted-foreground text-sm text-center py-4">
                        No employee record linked to this user.
                      </p>
                    )}
                  </TabsContent>
                </Tabs>
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0">
              {detailsUser && (
                <Button
                  variant="default"
                  onClick={() => {
                    setViewDetailsDialogOpen(false);
                    openEditDialog(detailsUser);
                  }}
                >
                  <Pencil className="h-4 w-4 mr-2" />
                  Edit
                </Button>
              )}
              <Button variant="outline" onClick={() => setViewDetailsDialogOpen(false)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit User Dialog */}
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit User</DialogTitle>
              <DialogDescription>
                Update user account details. Changes to name and phone will also sync to the linked employee record.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Full Name</Label>
                <Input
                  id="edit-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Full name"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  placeholder="Email address"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-phone">Phone</Label>
                <Input
                  id="edit-phone"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="+201234567890"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-role">Role</Label>
                <Select value={editRole} onValueChange={(v) => setEditRole(v as typeof editRole)}>
                  <SelectTrigger id="edit-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="manager">Manager</SelectItem>
                    <SelectItem value="accountant">Accountant</SelectItem>
                    <SelectItem value="user">Engineer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setEditDialogOpen(false)} disabled={editSaving}>
                Cancel
              </Button>
              <Button onClick={handleEditSave} disabled={editSaving || !editName || !editEmail}>
                {editSaving ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Pagination */}
        <DataTablePagination
          page={currentPage}
          perPage={perPage}
          total={total}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onPerPageChange={setPerPage}
          itemLabel={{ singular: 'user', plural: 'users' }}
          disabled={loading}
        />
      </div>
    </AdminLayout>
  );
}
