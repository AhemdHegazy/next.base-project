import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'

interface Props {
  active: boolean
}

export default function StatusBadge({ active }: Props) {
  const { t } = useTranslation()
  return (
    <Badge variant={active ? 'success' : 'destructive'}>
      {active ? t('common.active') : t('common.inactive')}
    </Badge>
  )
}
