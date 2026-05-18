import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocaleStore } from '@/stores/locale'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface Column<T> {
  key: string
  header: string
  render?: (row: T) => React.ReactNode
}

interface Meta {
  page: number
  per_page: number
  total: number
  last_page: number
}

interface Props<T> {
  data: T[]
  columns: Column<T>[]
  meta?: Meta
  onSearch?: (q: string) => void
  onPage?: (page: number) => void
  isLoading?: boolean
  searchPlaceholder?: string
  actions?: (row: T) => React.ReactNode
}

export default function DataTable<T extends { id: number }>({
  data,
  columns,
  meta,
  onSearch,
  onPage,
  isLoading,
  searchPlaceholder,
  actions,
}: Props<T>) {
  const { t } = useTranslation()
  const { dir } = useLocaleStore()
  const [query, setQuery] = useState('')

  const handleSearch = (v: string) => {
    setQuery(v)
    onSearch?.(v)
  }

  const PrevIcon = dir === 'rtl' ? ChevronRight : ChevronLeft
  const NextIcon = dir === 'rtl' ? ChevronLeft : ChevronRight

  return (
    <div className="space-y-4">
      {onSearch && (
        <Input
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder={searchPlaceholder ?? t('common.search')}
          className="max-w-xs"
        />
      )}
      <div className="rounded-lg border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className="px-4 py-3 text-start font-medium text-muted-foreground">
                  {c.header}
                </th>
              ))}
              {actions && (
                <th className="px-4 py-3 text-start font-medium text-muted-foreground">
                  {t('common.actions')}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={columns.length + (actions ? 1 : 0)} className="py-12 text-center text-muted-foreground">
                  {t('common.loading')}
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (actions ? 1 : 0)} className="py-12 text-center text-muted-foreground">
                  {t('common.noData')}
                </td>
              </tr>
            ) : (
              data.map((row) => (
                <tr key={row.id} className="border-t hover:bg-muted/30 transition-colors">
                  {columns.map((c) => (
                    <td key={c.key} className="px-4 py-3">
                      {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '')}
                    </td>
                  ))}
                  {actions && <td className="px-4 py-3">{actions(row)}</td>}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {meta && meta.last_page > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{t('common.total', { count: meta.total })}</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label={t('common.prevPage')}
              disabled={meta.page === 1}
              onClick={() => onPage?.(meta.page - 1)}
            >
              <PrevIcon className="h-4 w-4" />
            </Button>
            <span>{meta.page} / {meta.last_page}</span>
            <Button
              variant="outline"
              size="icon"
              aria-label={t('common.nextPage')}
              disabled={meta.page === meta.last_page}
              onClick={() => onPage?.(meta.page + 1)}
            >
              <NextIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
