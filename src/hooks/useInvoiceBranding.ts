import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { invoiceBrandingGateway, type InvoiceBrandingPayload } from '@/services/invoiceBrandingGateway';
import { toast } from '@/hooks/use-toast';

const QUERY_KEY = 'invoice-branding';

export function useInvoiceBranding(enabled = true) {
  return useQuery({
    queryKey: [QUERY_KEY],
    queryFn: () => invoiceBrandingGateway.get(),
    staleTime: 60_000,
    enabled,
  });
}

export function useUpdateInvoiceBranding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: InvoiceBrandingPayload) => invoiceBrandingGateway.update(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Branding updated' });
    },
    onError: (e: Error) => toast({ title: 'Update failed', description: e.message, variant: 'destructive' }),
  });
}

export function useUploadBrandingLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => invoiceBrandingGateway.uploadLogo(file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Logo uploaded' });
    },
    onError: (e: Error) => toast({ title: 'Upload failed', description: e.message, variant: 'destructive' }),
  });
}

export function useDeleteBrandingLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => invoiceBrandingGateway.deleteLogo(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Logo removed' });
    },
    onError: (e: Error) => toast({ title: 'Remove failed', description: e.message, variant: 'destructive' }),
  });
}

export function useUploadFooterLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => invoiceBrandingGateway.uploadFooterLogo(file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Footer logo uploaded' });
    },
    onError: (e: Error) => toast({ title: 'Upload failed', description: e.message, variant: 'destructive' }),
  });
}

export function useDeleteFooterLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => invoiceBrandingGateway.deleteFooterLogo(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: 'Footer logo removed' });
    },
    onError: (e: Error) => toast({ title: 'Remove failed', description: e.message, variant: 'destructive' }),
  });
}
