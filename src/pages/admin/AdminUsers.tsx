import { useEffect, useState } from 'react';
import { Search, MoreVertical, Ban, Plus, KeyRound, Unlock, Trash2, Download } from 'lucide-react';
import { AddAdminUserDialog } from '@/components/admin/AddAdminUserDialog';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { format } from 'date-fns';
import { toast } from 'sonner';
import {
  getUsers, suspendUser, unsuspendUser, resetUserPassword,
  deleteAdminUser, type AdminUser,
} from '@/services/adminUsersGateway';
import {
  Pagination, PaginationContent, PaginationItem,
  PaginationLink, PaginationNext, PaginationPrevious,
} from '@/components/ui/pagination';
import { ViewToggle } from '@/components/admin/ViewToggle';
import { exportToExcel } from '@/utils/exportExcel';

interface AdminUserProfile {
  id: string;
  name: string;
  email: string;
  role: 'admin';
  avatar_url: string | null;
  phone: string | null;
  created_at: string;
  suspended_at: string | null;
}

const initials = (name: string) =>
  name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'suspended'>('all');
  const [view, setView] = useState<'table' | 'grid'>('table');

  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState<string | number>(10);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [suspendDialogOpen, setSuspendDialogOpen] = useState(false);
  const [unsuspendDialogOpen, setUnsuspendDialogOpen] = useState(false);
  const [resetPasswordDialogOpen, setResetPasswordDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AdminUserProfile | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const params: Record<string, unknown> = {
        role: 'admin',
        page: currentPage,
        per_page: perPage === 'all' ? 999999 : perPage,
      };
      if (search) params.search = search;
      const result = await getUsers(params);
      const mappedUsers: AdminUserProfile[] = result.data.map((user: AdminUser) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'admin' as const,
        avatar_url: user.avatar_url || null,
        phone: user.phone || null,
        created_at: user.created_at,
        suspended_at: user.suspended_at || null,
      }));
      setUsers(mappedUsers);
      setTotalPages(result.meta.last_page || 1);
      setTotal(result.meta.total || 0);
    } catch (error: unknown) {
      const err = error as { message?: string };
      toast.error(err.message || 'فشل تحميل المشرفين');
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchUsers(); }, [currentPage, perPage]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (currentPage === 1) { fetchUsers(); } else { setCurrentPage(1); }
    }, 500);
    return () => clearTimeout(timer);
  }, [search]);

  const filteredUsers = filterStatus === 'all'
    ? users
    : filterStatus === 'suspended'
      ? users.filter((u) => u.suspended_at)
      : users.filter((u) => !u.suspended_at);

  const handleExport = () => {
    exportToExcel(
      filteredUsers.map((u) => ({
        ...u,
        status: u.suspended_at ? 'موقوف' : 'نشط',
      })) as unknown as Record<string, unknown>[],
      [
        { key: 'name', header: 'الاسم' },
        { key: 'email', header: 'البريد الإلكتروني' },
        { key: 'phone', header: 'الهاتف' },
        { key: 'status', header: 'الحالة' },
        { key: 'created_at', header: 'تاريخ الإنشاء' },
      ],
      'المشرفون',
    );
  };

  const handleSuspend = async () => {
    if (!selectedUser) return;
    try {
      setActionLoading(true);
      await suspendUser(selectedUser.id);
      toast.success(`تم إيقاف ${selectedUser.name}`);
      fetchUsers(); setSuspendDialogOpen(false); setSelectedUser(null);
    } catch (error: unknown) {
      toast.error((error as { message?: string }).message || 'فشل الإيقاف');
    } finally { setActionLoading(false); }
  };

  const handleUnsuspend = async () => {
    if (!selectedUser) return;
    try {
      setActionLoading(true);
      await unsuspendUser(selectedUser.id);
      toast.success(`تم إعادة تفعيل ${selectedUser.name}`);
      fetchUsers(); setUnsuspendDialogOpen(false); setSelectedUser(null);
    } catch (error: unknown) {
      toast.error((error as { message?: string }).message || 'فشل إعادة التفعيل');
    } finally { setActionLoading(false); }
  };

  const handleResetPassword = async () => {
    if (!selectedUser) return;
    try {
      setActionLoading(true);
      const response = await resetUserPassword(selectedUser.id);
      setTempPassword(response.temporary_password);
      toast.success('تم إعادة تعيين كلمة المرور');
    } catch (error: unknown) {
      toast.error((error as { message?: string }).message || 'فشل إعادة التعيين');
    } finally { setActionLoading(false); }
  };

  const handleDelete = async () => {
    if (!selectedUser) return;
    try {
      setActionLoading(true);
      await deleteAdminUser(selectedUser.id);
      toast.success(`تم حذف ${selectedUser.name}`);
      fetchUsers(); setDeleteDialogOpen(false); setSelectedUser(null);
    } catch (error: unknown) {
      toast.error((error as { message?: string }).message || 'فشل الحذف');
    } finally { setActionLoading(false); }
  };

  const ActionMenu = ({ user }: { user: AdminUserProfile }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        {user.suspended_at ? (
          <DropdownMenuItem onClick={() => { setSelectedUser(user); setUnsuspendDialogOpen(true); }}>
            <Unlock className="ml-2 h-4 w-4" /> إعادة تفعيل
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={() => { setSelectedUser(user); setSuspendDialogOpen(true); }}>
            <Ban className="ml-2 h-4 w-4" /> إيقاف
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => { setSelectedUser(user); setResetPasswordDialogOpen(true); }}>
          <KeyRound className="ml-2 h-4 w-4" /> إعادة تعيين كلمة المرور
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive"
          onClick={() => { setSelectedUser(user); setDeleteDialogOpen(true); }}>
          <Trash2 className="ml-2 h-4 w-4" /> حذف
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <AdminLayout title="المشرفون">
      <AddAdminUserDialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        onCreated={fetchUsers}
      />
      <div className="space-y-6 w-full max-w-full overflow-x-hidden">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row gap-4 justify-between">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="بحث في المشرفين..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v as typeof filterStatus)}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">الكل</SelectItem>
                <SelectItem value="active">نشط</SelectItem>
                <SelectItem value="suspended">موقوف</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleExport}>
              <Download className="ml-2 h-4 w-4" /> تصدير Excel
            </Button>
            <ViewToggle view={view} onChange={setView} />
            <Button onClick={() => setAddDialogOpen(true)} className="gap-2">
              <Plus className="h-4 w-4" /> إضافة مشرف
            </Button>
          </div>
        </div>

        {/* Grid view */}
        {view === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <Card key={i}><CardContent className="pt-6"><Skeleton className="h-24 w-full" /></CardContent></Card>
              ))
            ) : filteredUsers.length === 0 ? (
              <p className="col-span-full text-center text-muted-foreground py-8">لا يوجد مشرفون</p>
            ) : (
              filteredUsers.map((user) => (
                <Card key={user.id}>
                  <CardHeader className="flex flex-row-reverse items-center justify-between pb-2">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={user.avatar_url || undefined} />
                      <AvatarFallback className="bg-primary/10 text-primary text-sm">
                        {initials(user.name)}
                      </AvatarFallback>
                    </Avatar>
                    <ActionMenu user={user} />
                  </CardHeader>
                  <CardContent className="text-right">
                    <p className="font-semibold">{user.name}</p>
                    <p className="text-xs text-muted-foreground pt-2mt-0.5" dir="ltr">{user.email}</p>
                    <div className="flex gap-2 mt-3 justify-end">
                      {user.suspended_at ? (
                        <Badge variant="destructive">موقوف</Badge>
                      ) : (
                        <Badge className="bg-success/10 text-success border-0">نشط</Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        ) : (
          <Card className="w-full overflow-hidden">
            <CardContent className="p-0 w-full">
              <div className="overflow-x-auto w-full">
                <Table className="w-full">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-right">الاسم</TableHead>
                      <TableHead className="hidden md:table-cell text-right">البريد الإلكتروني</TableHead>
                      <TableHead className="hidden lg:table-cell text-right">الهاتف</TableHead>
                      <TableHead className="hidden sm:table-cell text-right">تاريخ الإنشاء</TableHead>
                      <TableHead className="text-right">الحالة</TableHead>
                      <TableHead className="text-right w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <TableRow key={i}>
                          <TableCell><Skeleton className="h-10 w-40" /></TableCell>
                          <TableCell className="hidden md:table-cell"><Skeleton className="h-4 w-32" /></TableCell>
                          <TableCell className="hidden lg:table-cell"><Skeleton className="h-4 w-24" /></TableCell>
                          <TableCell className="hidden sm:table-cell"><Skeleton className="h-4 w-20" /></TableCell>
                          <TableCell><Skeleton className="h-6 w-16" /></TableCell>
                          <TableCell><Skeleton className="h-8 w-8" /></TableCell>
                        </TableRow>
                      ))
                    ) : filteredUsers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                          لا يوجد مشرفون
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredUsers.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell className="text-right">
                            <div dir="rtl" className="flex items-center gap-3">
                              <Avatar className="h-9 w-9">
                                <AvatarImage src={user.avatar_url || undefined} />
                                <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                  {initials(user.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <p className="font-medium text-foreground">{user.name}</p>
                                <p className="text-xs text-muted-foreground pt-2md:hidden" dir="ltr">{user.email}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="hidden md:table-cell text-muted-foreground">
                            {user.email}
                          </TableCell>
                          <TableCell className="hidden lg:table-cell text-muted-foreground">
                            {user.phone || '-'}
                          </TableCell>
                          <TableCell className="hidden sm:table-cell text-muted-foreground text-sm">
                            {format(new Date(user.created_at), 'MMM d, yyyy')}
                          </TableCell>
                          <TableCell>
                            {user.suspended_at ? (
                              <Badge variant="destructive">موقوف</Badge>
                            ) : (
                              <Badge className="bg-success/10 text-success border-0">نشط</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <ActionMenu user={user} />
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-sm text-muted-foreground">
            عرض{' '}
            <span dir="ltr">{perPage === 'all' ? 1 : (currentPage - 1) * Number(perPage) + 1}</span>{' '}
            إلى{' '}
            <span dir="ltr">{perPage === 'all' ? total : Math.min(currentPage * Number(perPage), total)}</span>{' '}
            من <span dir="ltr">{total}</span> مشرف
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">لكل صفحة:</span>
              <Select value={perPage.toString()} onValueChange={(v) => {
                setPerPage(v === 'all' ? 'all' : Number(v)); setCurrentPage(1);
              }}>
                <SelectTrigger className="w-[80px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                  <SelectItem value="all">الكل</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                  />
                </PaginationItem>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum: number;
                  if (totalPages <= 5) { pageNum = i + 1; }
                  else if (currentPage <= 3) { pageNum = i + 1; }
                  else if (currentPage >= totalPages - 2) { pageNum = totalPages - 4 + i; }
                  else { pageNum = currentPage - 2 + i; }
                  return (
                    <PaginationItem key={pageNum}>
                      <PaginationLink
                        onClick={() => setCurrentPage(pageNum)}
                        isActive={currentPage === pageNum}
                        className="cursor-pointer"
                      >
                        {pageNum}
                      </PaginationLink>
                    </PaginationItem>
                  );
                })}
                <PaginationItem>
                  <PaginationNext
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </div>
      </div>

      {/* Suspend Dialog */}
      <AlertDialog open={suspendDialogOpen} onOpenChange={setSuspendDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>إيقاف المشرف</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من إيقاف {selectedUser?.name}؟ لن يتمكن من الوصول إلى لوحة التحكم.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleSuspend} disabled={actionLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {actionLoading ? 'جارٍ الإيقاف...' : 'إيقاف'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Unsuspend Dialog */}
      <AlertDialog open={unsuspendDialogOpen} onOpenChange={setUnsuspendDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>إعادة تفعيل المشرف</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من إعادة تفعيل {selectedUser?.name}؟
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleUnsuspend} disabled={actionLoading}>
              {actionLoading ? 'جارٍ التفعيل...' : 'تفعيل'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Password Dialog */}
      <Dialog open={resetPasswordDialogOpen} onOpenChange={setResetPasswordDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إعادة تعيين كلمة المرور</DialogTitle>
            <DialogDescription>إعادة تعيين كلمة المرور لـ {selectedUser?.name}</DialogDescription>
          </DialogHeader>
          {tempPassword ? (
            <div className="space-y-4 mt-4 mb-4">
              <p>تم إعادة تعيين كلمة المرور بنجاح لـ {selectedUser?.name}.</p>
              <div className="bg-muted p-4 rounded-lg">
                <p className="text-sm font-medium mb-2">كلمة المرور المؤقتة:</p>
                <p className="text-lg font-mono font-bold break-all" dir="ltr">{tempPassword}</p>
                <p className="text-xs text-muted-foreground pt-2mt-2">
                  شارك هذه الكلمة عبر قناة آمنة. يجب تغييرها عند أول تسجيل دخول.
                </p>
              </div>
            </div>
          ) : (
            <p>سيتم توليد كلمة مرور مؤقتة جديدة لـ {selectedUser?.name}.</p>
          )}
          <DialogFooter>
            {tempPassword ? (
              <Button onClick={() => {
                setResetPasswordDialogOpen(false);
                setTempPassword(null);
                setSelectedUser(null);
              }}>إغلاق</Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setResetPasswordDialogOpen(false)} disabled={actionLoading}>
                  إلغاء
                </Button>
                <Button onClick={handleResetPassword} disabled={actionLoading}>
                  {actionLoading ? 'جارٍ الإعادة...' : 'إعادة التعيين'}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف المشرف</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف {selectedUser?.name}؟ لا يمكن التراجع عن هذا الإجراء.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={actionLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {actionLoading ? 'جارٍ الحذف...' : 'حذف'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
