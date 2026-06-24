/**
 * Admin Deletion Requests List
 *
 * Shows pending and processed attachment deletion requests.
 * Admin can approve or reject pending requests.
 */

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, FileWarning, CheckCircle, XCircle, Eye } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { useDeletionRequests } from '@/hooks/useDeletionRequests';
import { formatDistanceToNow } from 'date-fns';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

const STATUS_BADGES = {
  pending: { variant: 'outline' as const, label: 'Pending' },
  approved: { variant: 'default' as const, label: 'Approved' },
  rejected: { variant: 'secondary' as const, label: 'Rejected' },
};

export default function DeletionRequestsList() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [statusFilter, setStatusFilter] = useState<string>('pending');

  const { data, isLoading, isFetching } = useDeletionRequests({
    status: statusFilter === 'all' ? undefined : statusFilter,
    page,
    per_page: perPage,
  });

  const requests = data?.data ?? [];
  const meta = data?.meta;

  return (
    <AdminLayout title="Deletion Requests">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileWarning className="h-5 w-5" />
              Attachment Deletion Requests
            </CardTitle>
            <CardDescription>
              Review and manage file deletion requests from accountants
            </CardDescription>
          </div>
          <div className="w-48">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <CheckCircle className="h-10 w-10 mx-auto mb-3 opacity-50" />
              <p className="text-sm">
                {statusFilter === 'pending'
                  ? 'No pending deletion requests.'
                  : 'No deletion requests found.'}
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>File</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead>Requested By</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((request) => (
                    <TableRow
                      key={request.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => navigate(`/admin/deletion-requests/${request.id}`)}
                    >
                      <TableCell>
                        <div className="font-medium text-sm">{request.attachment.file_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {request.attachment.file_type}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{request.attachment.project.code}</div>
                        <div className="text-xs text-muted-foreground truncate max-w-[150px]">
                          {request.attachment.project.name}
                        </div>
                      </TableCell>
                      <TableCell>
                        {request.requested_by ? (
                          <div>
                            <div className="text-sm">{request.requested_by.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {request.requested_by.role}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDistanceToNow(new Date(request.created_at), { addSuffix: true })}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_BADGES[request.status].variant}>
                          {STATUS_BADGES[request.status].label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/admin/deletion-requests/${request.id}`);
                          }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {meta && meta.last_page > 1 && (
                <div className="mt-4">
                  <DataTablePagination
                    page={page}
                    perPage={perPage}
                    total={meta.total}
                    totalPages={meta.last_page}
                    onPageChange={setPage}
                    onPerPageChange={(size) => {
                      setPerPage(size);
                      setPage(1);
                    }}
                    disabled={isFetching}
                    itemLabel={{ singular: 'request', plural: 'requests' }}
                  />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
