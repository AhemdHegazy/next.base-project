import { Badge } from '@/components/ui/badge';
import { SimpleReferenceCrud } from '@/components/common/SimpleReferenceCrud';
import {
  useCreatePosition,
  useDeletePosition,
  usePositionsList,
  useReorderPositions,
  useUpdatePosition,
} from '@/hooks/usePositions';

export default function PositionsSettingsPage() {
  return (
    <SimpleReferenceCrud
      pageTitle="Positions"
      cardTitle="Positions"
      cardDescription="Job titles HR assigns to employees. The employee form's Position dropdown reads from this table."
      itemLabel={{ singular: 'position', plural: 'positions' }}
      columns={[
        { key: 'name', label: 'Name', className: 'font-medium' },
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
        { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'Structural Engineer' },
        { key: 'description', label: 'Description', type: 'textarea' },
        { key: 'is_active', label: 'Active', type: 'switch', defaultValue: true },
        { key: 'sort_order', label: 'Sort order', type: 'number', min: 0 },
      ]}
      useList={usePositionsList as never}
      useCreate={useCreatePosition as never}
      useUpdate={useUpdatePosition as never}
      useDelete={useDeletePosition as never}
      useReorder={useReorderPositions as never}
      getName={row => String(row.name ?? '')}
      searchableKeys={['name']}
      exportFilename="positions"
    />
  );
}
