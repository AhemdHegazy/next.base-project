import { Badge } from '@/components/ui/badge';
import { SimpleReferenceCrud } from '@/components/common/SimpleReferenceCrud';
import {
  useCreateDepartment,
  useDeleteDepartment,
  useDepartmentsList,
  useReorderDepartments,
  useUpdateDepartment,
} from '@/hooks/useDepartments';

export default function DepartmentsSettingsPage() {
  return (
    <SimpleReferenceCrud
      pageTitle="Departments"
      cardTitle="Departments"
      cardDescription="Organisational units HR groups employees into. The employee form's Department dropdown reads from this table."
      itemLabel={{ singular: 'department', plural: 'departments' }}
      columns={[
        { key: 'name', label: 'Name', className: 'font-medium' },
        { key: 'code', label: 'Code', className: 'font-mono text-muted-foreground' },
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
        { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'Engineering' },
        { key: 'code', label: 'Code', type: 'text', placeholder: 'ENG', maxLength: 16 },
        { key: 'description', label: 'Description', type: 'textarea' },
        { key: 'is_active', label: 'Active', type: 'switch', defaultValue: true },
        { key: 'sort_order', label: 'Sort order', type: 'number', min: 0 },
      ]}
      useList={useDepartmentsList as never}
      useCreate={useCreateDepartment as never}
      useUpdate={useUpdateDepartment as never}
      useDelete={useDeleteDepartment as never}
      useReorder={useReorderDepartments as never}
      getName={row => String(row.name ?? '')}
      searchableKeys={['name', 'code']}
      exportFilename="departments"
    />
  );
}
