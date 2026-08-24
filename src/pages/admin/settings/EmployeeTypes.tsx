import { Badge } from '@/components/ui/badge';
import { SimpleReferenceCrud } from '@/components/common/SimpleReferenceCrud';
import {
  useCreateEmployeeType,
  useDeleteEmployeeType,
  useEmployeeTypesList,
  useReorderEmployeeTypes,
  useUpdateEmployeeType,
} from '@/hooks/useEmployeeTypes';

const PAY_SCHEME_LABELS: Record<string, string> = {
  full_time: 'Full time (monthly salary)',
  part_time: 'Part time (hourly + half commitment)',
  freelance: 'Freelance (hourly only)',
};

export default function EmployeeTypesSettingsPage() {
  return (
    <SimpleReferenceCrud
      pageTitle="Employment types"
      cardTitle="Employment types"
      cardDescription="Configure how each employment type affects payroll: monthly salary, hourly with half-month commitment, or pure hourly with no overtime."
      itemLabel={{ singular: 'employment type', plural: 'employment types' }}
      columns={[
        { key: 'code', label: 'Code', className: 'w-[120px] font-mono font-medium' },
        { key: 'name', label: 'Name' },
        {
          key: 'pay_scheme',
          label: 'Pay scheme',
          className: 'w-[220px]',
          render: v => (
            <Badge variant="outline">{PAY_SCHEME_LABELS[String(v)] ?? String(v)}</Badge>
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
          placeholder: 'full_time',
          maxLength: 32,
        },
        { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'Full Time' },
        {
          key: 'pay_scheme',
          label: 'Pay scheme',
          type: 'select',
          required: true,
          defaultValue: 'full_time',
          options: [
            { value: 'full_time', label: PAY_SCHEME_LABELS.full_time },
            { value: 'part_time', label: PAY_SCHEME_LABELS.part_time },
            { value: 'freelance', label: PAY_SCHEME_LABELS.freelance },
          ],
        },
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
