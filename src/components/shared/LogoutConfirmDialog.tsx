import { Loader2, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

interface LogoutConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  loading?: boolean;
}

export function LogoutConfirmDialog({ open, onClose, onConfirm, loading }: LogoutConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !loading) onClose(); }}>
      <DialogContent dir="rtl" className="max-w-sm [&>button]:left-4 [&>button]:right-auto">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center shrink-0">
              <LogOut className="h-5 w-5 text-destructive" />
            </div>
            <DialogTitle className="text-right text-lg">تأكيد تسجيل الخروج</DialogTitle>
          </div>
        </DialogHeader>

        <p className="text-sm text-muted-foreground text-right pr-1">
          هل أنت متأكد أنك تريد تسجيل الخروج من النظام؟
        </p>

        <DialogFooter className="flex gap-2 flex-row-reverse sm:justify-start mt-2">
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={loading}
            className="flex items-center gap-2"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            تسجيل الخروج
          </Button>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            إلغاء
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
