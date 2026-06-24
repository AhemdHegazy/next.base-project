import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MoreHorizontal, Eye, Ban, Plus, KeyRound, LogIn, Unlock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { LaravelApiError } from '@/integrations/laravel/client';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import { getUsers, suspendUser, unsuspendUser, resetUserPassword, type AdminUser } from '@/services/adminUsersGateway';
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

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'manager' | 'admin' | 'accountant';
  avatar_url: string | null;
  phone: string | null;
  created_at: string;
  suspended_at: string | null;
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
  const [viewDetailsDialogOpen, setViewDetailsDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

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
      setActionLoading(false);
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
                              onClick={() => {
                                setSelectedUser(user);
                                setViewDetailsDialogOpen(true);
                              }}
                            >
                              <Eye className="h-4 w-4 mr-2" />
                              View Details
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
                <Button onClick={closeResetPasswordDialog}>Close</Button>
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

        {/* View Details Dialog — read-only summary of the user row. */}
        <Dialog open={viewDetailsDialogOpen} onOpenChange={setViewDetailsDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>User details</DialogTitle>
              <DialogDescription>
                Read-only view. Use the action menu on the row to suspend or reset the password.
              </DialogDescription>
            </DialogHeader>

            {selectedUser && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar className="h-12 w-12">
                    <AvatarImage src={selectedUser.avatar_url ?? undefined} alt={selectedUser.name} />
                    <AvatarFallback>{getInitials(selectedUser.name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="font-medium truncate">{selectedUser.name}</div>
                    <div className="text-xs text-muted-foreground truncate">{selectedUser.email}</div>
                  </div>
                </div>

                <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Role</dt>
                  <dd className="col-span-2">
                    <Badge variant="outline">{selectedUser.role}</Badge>
                  </dd>

                  <dt className="text-muted-foreground">Status</dt>
                  <dd className="col-span-2">
                    <Badge variant={isSuspended(selectedUser) ? 'destructive' : 'default'}>
                      {isSuspended(selectedUser) ? 'Suspended' : 'Active'}
                    </Badge>
                  </dd>

                  <dt className="text-muted-foreground">Phone</dt>
                  <dd className="col-span-2">{selectedUser.phone || '—'}</dd>

                  <dt className="text-muted-foreground">Joined</dt>
                  <dd className="col-span-2">
                    {format(new Date(selectedUser.created_at), 'MMM d, yyyy')}
                  </dd>

                  {isSuspended(selectedUser) && selectedUser.suspended_at && (
                    <>
                      <dt className="text-muted-foreground">Suspended</dt>
                      <dd className="col-span-2">
                        {format(new Date(selectedUser.suspended_at), 'MMM d, yyyy')}
                      </dd>
                    </>
                  )}

                  <dt className="text-muted-foreground">User ID</dt>
                  <dd className="col-span-2 font-mono text-xs break-all">{selectedUser.id}</dd>
                </dl>
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setViewDetailsDialogOpen(false)}>
                Close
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
