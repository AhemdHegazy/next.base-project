import { Badge } from '@/components/ui/badge';
import { SimpleReferenceCrud } from '@/components/common/SimpleReferenceCrud';
import {
  useCreateProjectKind,
  useDeleteProjectKind,
  useProjectKindsList,
  useReorderProjectKinds,
  useUpdateProjectKind,
} from '@/hooks/useProjectKinds';

export default function ProjectKindsSettingsPage() {
  return (
    <SimpleReferenceCrud
      pageTitle="Project sectors"
      cardTitle="Project sectors"
      cardDescription="The short label shown next to each project on timesheets and reports (C = Concrete, T = Technical). Add new sectors as scope expands."
      itemLabel={{ singular: 'project sector', plural: 'project sectors' }}
      columns={[
        { key: 'code', label: 'Code', className: 'w-[80px] font-mono font-medium' },
        { key: 'name', label: 'Name (EN)' },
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
          placeholder: 'C',
          uppercase: true,
          maxLength: 8,
        },
        { key: 'name', label: 'Name (English)', type: 'text', required: true, placeholder: 'Concrete' },
        { key: 'name_ar', label: 'Name (Arabic)', type: 'text', placeholder: 'خرسانة', dir: 'rtl' },
        { key: 'is_active', label: 'Active', type: 'switch', defaultValue: true },
        { key: 'sort_order', label: 'Sort order', type: 'number', min: 0 },
      ]}
      useList={useProjectKindsList as never}
      useCreate={useCreateProjectKind as never}
      useUpdate={useUpdateProjectKind as never}
      useDelete={useDeleteProjectKind as never}
      useReorder={useReorderProjectKinds as never}
      getName={row => String(row.name ?? '')}
      searchableKeys={['code', 'name']}
      exportFilename="project-kinds"
    />
  );
}
