import { Badge } from '@/components/ui/badge';
import { SimpleReferenceCrud } from '@/components/common/SimpleReferenceCrud';
import {
  useCreateNonBillableCategory,
  useDeleteNonBillableCategory,
  useNonBillableCategoriesList,
  useReorderNonBillableCategories,
  useUpdateNonBillableCategory,
} from '@/hooks/useNonBillableCategories';

export default function NonBillableCategoriesSettingsPage() {
  return (
    <SimpleReferenceCrud
      pageTitle="Non-Billable Categories"
      cardTitle="Non-billable categories"
      cardDescription="Hour categories for non-project time (vacation, training, office work, …). Engineers pick from this list when logging non-billable hours on the timesheet grid."
      itemLabel={{ singular: 'category', plural: 'categories' }}
      columns={[
        { key: 'name_en', label: 'Name (EN)', className: 'font-medium' },
        {
          key: 'name_ar',
          label: 'Name (AR)',
          className: 'text-muted-foreground',
          render: v => (v ? String(v) : '—'),
        },
        {
          key: 'key',
          label: 'Key',
          className: 'text-xs font-mono text-muted-foreground',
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
        { key: 'name_en', label: 'Name (English)', type: 'text', required: true },
        { key: 'name_ar', label: 'Name (Arabic)', type: 'text' },
        { key: 'is_active', label: 'Active', type: 'switch', defaultValue: true },
        { key: 'sort_order', label: 'Sort order', type: 'number', min: 0 },
      ]}
      useList={useNonBillableCategoriesList as never}
      useCreate={useCreateNonBillableCategory as never}
      useUpdate={useUpdateNonBillableCategory as never}
      useDelete={useDeleteNonBillableCategory as never}
      useReorder={useReorderNonBillableCategories as never}
      getName={row => String(row.name_en ?? '')}
      searchableKeys={['name_en', 'name_ar', 'key']}
      exportFilename="non-billable-categories"
    />
  );
}
