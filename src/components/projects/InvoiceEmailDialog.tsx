/**
 * InvoiceEmailDialog — admin types recipient/subject/body, the
 * generated PDF gets attached server-side.
 */

import { useEffect, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSendInvoiceEmail } from '@/hooks/useProjectInvoices';
import type { Invoice } from '@/types/invoice';

interface InvoiceEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectName: string;
  invoice: Invoice;
  contactPersonEmail?: string | null;
}

export function InvoiceEmailDialog({
  open,
  onOpenChange,
  projectId,
  projectName,
  invoice,
  contactPersonEmail,
}: InvoiceEmailDialogProps) {
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const sendMutation = useSendInvoiceEmail();

  useEffect(() => {
    if (!open) return;
    setTo(contactPersonEmail || invoice.client?.email || '');
    setCc('');
    setSubject(`Invoice ${invoice.invoice_number} — ${projectName}`);
    setBody(
      `Dear ${invoice.client?.name ?? 'Client'},\n\n` +
        `Please find attached invoice ${invoice.invoice_number} for ${invoice.subject}.\n\n` +
        `Kind regards,\nRigid Engineering Consultants`,
    );
  }, [open, invoice, projectName]);

  const ccList = cc
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const submit = () => {
    sendMutation.mutate(
      {
        projectId,
        invoiceId: invoice.id,
        payload: {
          to: to.trim(),
          cc: ccList,
          subject: subject.trim(),
          body,
        },
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  const canSend = to.trim() && subject.trim() && body.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Email invoice</DialogTitle>
          <DialogDescription>
            The PDF for <strong>{invoice.invoice_number}</strong> will be attached automatically.
            Sending will mark a Draft invoice as Sent.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label htmlFor="email_to">To</Label>
            <Input
              id="email_to"
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="client@example.com"
            />
          </div>
          <div>
            <Label htmlFor="email_cc">CC (optional, comma-separated)</Label>
            <Input
              id="email_cc"
              value={cc}
              onChange={(e) => setCc(e.target.value)}
              placeholder="manager@example.com, accounts@example.com"
            />
          </div>
          <div>
            <Label htmlFor="email_subject">Subject</Label>
            <Input
              id="email_subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="email_body">Message</Label>
            <Textarea
              id="email_body"
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!canSend || sendMutation.isPending}>
            {sendMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Send className="h-4 w-4 mr-2" />
            )}
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
