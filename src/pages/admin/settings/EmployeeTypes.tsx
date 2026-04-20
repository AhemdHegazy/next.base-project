import { Badge } from '@/components/ui/badge';
import { SimpleReferenceCrud } from '@/components/common/SimpleReferenceCrud';
import {
  useCreateEmployeeType,
  useDeleteEmployeeType,
  useEmployeeTypesList,
  useReorderEmployeeTypes,
  useUpdateEmployeeType,
} from '@/hooks/useEmployeeTypes';

export default function EmployeeTypesSettingsPage() {
  return (
    <SimpleReferenceCrud
      pageTitle="Employment types"
      cardTitle="Employment types"
      cardDescription="Full-time / part-time / contract buckets the employee form assigns to each record. Replaces the old hard-coded enum."
      itemLabel={{ singular: 'employment type', plural: 'employment types' }}
      columns={[
        { key: 'code', label: 'Code', className: 'w-[120px] font-mono font-medium' },
        { key: 'name', label: 'Name' },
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
          placeholder: 'full_time',
          maxLength: 32,
        },
        { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'Full Time' },
        { key: 'description', label: 'Description', type: 'textarea' },
        { key: 'is_active', label: 'Active', type: 'switch', defaultValue: true },
        { key: 'sort_order', label: 'Sort order', type: 'number', min: 0 },
      ]}
      useList={useEmployeeTypesList as never}
      useCreate={useCreateEmployeeType as never}
      useUpdate={useUpdateEmployeeType as never}
      useDelete={useDeleteEmployeeType as never}
      useReorder={useReorderEmployeeTypes as never}
      getName={row => String(row.name ?? '')}
      searchableKeys={['code', 'name']}
      exportFilename="employment-types"
    />
  );
}
