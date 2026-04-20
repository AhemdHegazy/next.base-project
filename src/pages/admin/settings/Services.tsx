import { Badge } from '@/components/ui/badge';
import { SimpleReferenceCrud } from '@/components/common/SimpleReferenceCrud';
import {
  useCreateService,
  useDeleteService,
  useReorderServices,
  useServicesList,
  useUpdateService,
} from '@/hooks/useServices';

export default function ServicesSettingsPage() {
  return (
    <SimpleReferenceCrud
      pageTitle="Services"
      cardTitle="Services catalog"
      cardDescription="The service vocabulary projects can choose from (Concrete Design, Steel Design, Technical Report, …). The project form reads from this table."
      itemLabel={{ singular: 'service', plural: 'services' }}
      columns={[
        { key: 'name_en', label: 'Name (EN)', className: 'font-medium' },
        {
          key: 'name_ar',
          label: 'Name (AR)',
          className: 'text-muted-foreground',
          render: v => (v ? String(v) : '—'),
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
      useList={useServicesList as never}
      useCreate={useCreateService as never}
      useUpdate={useUpdateService as never}
      useDelete={useDeleteService as never}
      useReorder={useReorderServices as never}
      getName={row => String(row.name_en ?? '')}
      searchableKeys={['name_en', 'name_ar']}
      exportFilename="services"
    />
  );
}
