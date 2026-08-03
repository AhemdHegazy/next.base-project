import { Loader2, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
      {/* Two lines and two buttons — no scroll region to manage, and the sticky
          footer of the scrolling body would otherwise ride up over the text. */}
      <DialogContent
        dir="rtl"
        scrollable={false}
        className="max-w-sm [&>button]:left-4 [&>button]:right-auto"
      >
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center shrink-0">
              <LogOut className="h-5 w-5 text-destructive" />
            </div>
            <DialogTitle className="text-right text-lg">تأكيد تسجيل الخروج</DialogTitle>
          </div>
          <DialogDescription className="text-right">
            هل أنت متأكد أنك تريد تسجيل الخروج من النظام؟
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="flex gap-2 flex-row-reverse sm:justify-start">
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
