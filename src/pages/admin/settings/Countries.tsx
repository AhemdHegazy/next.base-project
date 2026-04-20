import { Badge } from '@/components/ui/badge';
import { SimpleReferenceCrud } from '@/components/common/SimpleReferenceCrud';
import {
  useCreateCountry,
  useDeleteCountry,
  useCountriesList,
  useReorderCountries,
  useUpdateCountry,
} from '@/hooks/useCountries';

export default function CountriesSettingsPage() {
  return (
    <SimpleReferenceCrud
      pageTitle="Countries"
      cardTitle="Countries"
      cardDescription="Countries used to assign project locations. Add or manage country entries here."
      itemLabel={{ singular: 'country', plural: 'countries' }}
      columns={[
        { key: 'code', label: 'Code', className: 'w-[80px] font-mono font-medium' },
        { key: 'name_en', label: 'Name (EN)', className: 'font-medium' },
        {
          key: 'name_ar',
          label: 'Name (AR)',
          render: v => (
            <span dir="rtl" className="text-muted-foreground">
              {typeof v === 'string' && v.length > 0 ? v : '—'}
            </span>
          ),
        },
        { key: 'sort_order', label: 'Order', className: 'w-[80px] text-muted-foreground' },
        {
          key: 'is_active',
          label: 'Active',
          className: 'w-[100px]',
          render: v => (
            <Badge variant={v ? 'default' : 'secondary'}>
              {v ? 'Active' : 'Inactive'}
            </Badge>
          ),
        },
      ]}
      fields={[
        {
          key: 'code',
          label: 'Code',
          type: 'text',
          required: true,
          placeholder: 'EG',
          uppercase: true,
          maxLength: 8,
        },
        { key: 'name_en', label: 'Name (English)', type: 'text', required: true, placeholder: 'Egypt' },
        { key: 'name_ar', label: 'Name (Arabic)', type: 'text', placeholder: 'مصر', dir: 'rtl' },
        { key: 'is_active', label: 'Active', type: 'switch', defaultValue: true },
        { key: 'sort_order', label: 'Sort order', type: 'number', min: 0 },
      ]}
      useList={useCountriesList as never}
      useCreate={useCreateCountry as never}
      useUpdate={useUpdateCountry as never}
      useDelete={useDeleteCountry as never}
      useReorder={useReorderCountries as never}
      getName={row => String(row.name_en ?? '')}
      searchableKeys={['code', 'name_en', 'name_ar']}
      exportFilename="countries"
    />
  );
}
