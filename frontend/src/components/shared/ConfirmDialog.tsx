import { useTranslation } from 'react-i18next'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface Props {
  open: boolean
  onConfirm: () => void
  onCancel: () => void
  title?: string
  isLoading?: boolean
}

export default function ConfirmDialog({ open, onConfirm, onCancel, title, isLoading }: Props) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{title ?? t('common.confirm')}</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm mt-2">
          {t('common.confirm')}؟
        </p>
        <div className="flex gap-3 justify-end mt-4">
          <Button variant="outline" onClick={onCancel} disabled={isLoading}>
            {t('common.cancel')}
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={isLoading}>
            {isLoading ? t('common.loading') : t('common.confirm')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
