import { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2, Plus, Shield } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { permissionEnLabel, permissionArLabel } from '@/lib/permission-labels';

interface Permission { id: number; name: string }
interface Role {
  id: number;
  name: string;
  users_count?: number;
  permissions: Permission[];
}

export default function AdminRolesPermissionsPage() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [allPermissions, setAllPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [checkedPerms, setCheckedPerms] = useState<Set<string>>(new Set());
  const [savingPerms, setSavingPerms] = useState(false);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [roleName, setRoleName] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (f: string) => setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        adminApi.roles.list(),
        adminApi.permissions.list(),
      ]);
      const rolesData = (rolesRes.data as { data: Role[] }).data ?? rolesRes.data;
      const permsData = (permsRes.data as { data: Permission[] }).data ?? permsRes.data;
      const rolesArr = Array.isArray(rolesData) ? rolesData : [];
      const permsArr = Array.isArray(permsData) ? permsData : [];
      setRoles(rolesArr);
      setAllPermissions(permsArr);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الأدوار');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const selectRole = (role: Role) => {
    setSelectedRole(role);
    setCheckedPerms(new Set(role.permissions.map((p) => p.name)));
  };

  const togglePerm = (name: string) => {
    setCheckedPerms((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  };

  const savePermissions = async () => {
    if (!selectedRole) return;
    setSavingPerms(true);
    try {
      await adminApi.roles.syncPermissions(selectedRole.id, Array.from(checkedPerms));
      toast.success('تم حفظ الصلاحيات');
      await loadData();
    } catch (err) {
      console.error(err);
      toast.error('فشل حفظ الصلاحيات');
    } finally { setSavingPerms(false); }
  };

  const submitCreate = async () => {
    if (!roleName.trim()) return;
    setSaving(true);
    try {
      await adminApi.roles.create({ name: roleName.trim() });
      toast.success('تم إنشاء الدور');
      setCreating(false);
      setRoleName('');
      await loadData();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إنشاء الدور');
    } finally { setSaving(false); }
  };

  const submitUpdate = async () => {
    if (!editing || !roleName.trim()) return;
    setSaving(true);
    try {
      await adminApi.roles.update(editing.id, { name: roleName.trim() });
      toast.success('تم تحديث الدور');
      setEditing(null);
      setRoleName('');
      await loadData();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل تحديث الدور');
    } finally { setSaving(false); }
  };

  const submitDelete = async () => {
    if (deleteId === null) return;
    setDeleting(true);
    try {
      await adminApi.roles.remove(deleteId);
      toast.success('تم حذف الدور');
      setDeleteId(null);
      if (selectedRole?.id === deleteId) setSelectedRole(null);
      await loadData();
    } catch (err) {
      console.error(err);
      toast.error('فشل حذف الدور');
    } finally { setDeleting(false); }
  };

  return (
    <AdminLayout title="الأدوار والصلاحيات">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Roles Panel */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">الأدوار</h2>
            <Button size="sm" onClick={() => { setRoleName(''); setFieldErrors({}); setCreating(true); }}>
              <Plus className="h-4 w-4 mr-1" /> دور جديد
            </Button>
          </div>

          <div className="rounded-lg border bg-card divide-y admin-page-in">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="p-3">
                  <div className="admin-shimmer-row" style={{ animationDelay: `${i * 80}ms` }} />
                </div>
              ))
            ) : roles.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground">لا توجد أدوار</div>
            ) : (
              roles.map((role, idx) => (
                <div
                  key={role.id}
                  className={`flex items-center justify-between p-3 cursor-pointer hover:bg-muted/50 transition-colors admin-row-in ${selectedRole?.id === role.id ? 'bg-primary/10 border-l-4 border-primary' : ''}`}
                  style={{ animationDelay: `${idx * 35}ms` }}
                  onClick={() => selectRole(role)}
                >
                  <div>
                    <div className="font-medium capitalize">{role.name}</div>
                    <div className="text-xs text-muted-foreground pt-2flex gap-1 mt-0.5 flex-wrap">
                      {role.permissions.slice(0, 3).map((p) => (
                        <Badge key={p.id} variant="secondary" className="text-xs">{permissionArLabel(p.name)}</Badge>
                      ))}
                      {role.permissions.length > 3 && (
                        <Badge variant="secondary" className="text-xs">+{role.permissions.length - 3}</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); setRoleName(role.name); setFieldErrors({}); setEditing(role); }}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); setDeleteId(role.id); }}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Permissions Panel */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Shield className="h-5 w-5" />
              {selectedRole ? `الصلاحيات — ${selectedRole.name}` : 'اختر دورًا'}
            </h2>
            {selectedRole && (
              <Button size="sm" onClick={savePermissions} disabled={savingPerms}>
                {savingPerms ? 'جارٍ الحفظ...' : 'حفظ الصلاحيات'}
              </Button>
            )}
          </div>

          {!selectedRole ? (
            <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground">
              اختر دورًا من اليمين لإدارة صلاحياته
            </div>
          ) : (
            <div className="rounded-lg border bg-card p-2 max-h-[500px] overflow-y-auto divide-y">
              {allPermissions.map((perm) => {
                const checked = checkedPerms.has(perm.name);
                return (
                  <label
                    key={perm.id}
                    htmlFor={`perm-${perm.id}`}
                    className={`flex items-center gap-3 p-2.5 rounded-md cursor-pointer transition-colors hover:bg-muted/50 ${checked ? 'bg-primary/5' : ''}`}
                  >
                    <Checkbox
                      id={`perm-${perm.id}`}
                      checked={checked}
                      onCheckedChange={() => togglePerm(perm.name)}
                    />
                    <div className="flex-1 min-w-0 text-right">
                      <div className="text-sm font-medium leading-tight" dir="ltr">{permissionEnLabel(perm.name)}</div>
                      <div className="text-xs text-muted-foreground pt-2leading-tight mt-0.5">{permissionArLabel(perm.name)}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create Role Dialog */}
      <Dialog open={creating} onOpenChange={(open) => { if (!open) { setCreating(false); setFieldErrors({}); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>إنشاء دور</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4 mb-4">
            <div className="space-y-2">
              <Label>اسم الدور</Label>
              <Input value={roleName} onChange={(e) => { setRoleName(e.target.value); clearFieldError('name'); }} placeholder="مثال: مشرف" />
              <FieldError msg={fieldErrors.name} />
            </div>
            <Button onClick={submitCreate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'إنشاء'}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Role Dialog */}
      <Dialog open={!!editing} onOpenChange={(open) => { if (!open) { setEditing(null); setFieldErrors({}); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>تعديل دور</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-4 mb-4">
            <div className="space-y-2">
              <Label>اسم الدور</Label>
              <Input value={roleName} onChange={(e) => { setRoleName(e.target.value); clearFieldError('name'); }} />
              <FieldError msg={fieldErrors.name} />
            </div>
            <Button onClick={submitUpdate} disabled={saving} className="w-full">{saving ? 'جارٍ الحفظ...' : 'حفظ'}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف الدور؟</AlertDialogTitle>
            <AlertDialogDescription>لا يمكن التراجع عن هذا الإجراء.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={submitDelete} disabled={deleting}>{deleting ? 'جارٍ الحذف...' : 'حذف'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
